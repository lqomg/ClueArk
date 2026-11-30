import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { Agent, OpenAIProvider, Runner, setOpenAIAPI } from '@openai/agents';
import { Types } from 'mongoose';
import { getEnvLlmTaskRoute, loadHengRuntimeConfig } from '../llm/llm-env.config';
import { LlmRouterService } from '../llm/llm-router.service';
import { LlmProvidersService } from '../llm-providers/llm-providers.service';
import { LoggerService } from '../logger';
import { buildHengSystemPrompt, hengFallbackAssistantText } from './heng.prompts';
import { HengToolsService, type HengToolContext } from './heng-tools.service';
import {
  FALLBACK_APP_LOCALE,
  normalizeLocale,
  type SupportedLocale,
} from '../../common/utils/locale.utils';
import {
  activityFromToolCall,
  activityFromToolOutput,
  textDeltaFromModelEvent,
  type HengActivity,
  type HengStreamEvent,
} from './heng-stream.util';
import { questionsFromAskUser, questionsFromToolOutput, userHasNamedSubject } from './heng-questions.util';
import { hengDeletedMonitorSystemNote } from './heng-ui-copy';

setOpenAIAPI('chat_completions');

function toolCallItem(item: unknown): { rawItem?: unknown; output?: unknown } {
  if (!item || typeof item !== 'object') return {};
  const row = item as { rawItem?: unknown; output?: unknown };
  if (row.rawItem && typeof row.rawItem === 'object') {
    return { rawItem: row.rawItem, output: row.output };
  }
  return { rawItem: item };
}

@Injectable()
export class HengAgentService {
  private readonly logger: ReturnType<LoggerService['createLogger']>;

  constructor(
    private readonly llmRouter: LlmRouterService,
    private readonly providers: LlmProvidersService,
    private readonly tools: HengToolsService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(HengAgentService.name);
  }

  private async resolveProvider() {
    const ready = await this.llmRouter.isTaskReady('heng');
    if (!ready) throw new ServiceUnavailableException('heng_llm_not_configured');
    const slugs = this.llmRouter.resolveProviderSlugsForTask('heng');
    for (const slug of slugs) {
      const provider = await this.providers.resolveBySlug(slug);
      if (provider?.apiKey && provider.baseUrl) {
        const modelOverride = getEnvLlmTaskRoute('heng').model?.trim();
        return {
          ...provider,
          defaultModel: modelOverride || provider.defaultModel,
        };
      }
    }
    throw new ServiceUnavailableException('heng_llm_not_configured');
  }

  private buildRunner(provider: {
    apiKey: string;
    baseUrl: string;
    defaultModel: string;
  }) {
    const modelProvider = new OpenAIProvider({
      apiKey: provider.apiKey,
      baseURL: provider.baseUrl.replace(/\/+$/, ''),
      useResponses: false,
    });
    return new Runner({ modelProvider });
  }

  async *streamSessionTurn(input: {
    userId: string;
    sessionId: string;
    monitorId: string | null;
    linkedMonitorDeleted?: boolean;
    linkedMonitorTitle?: string;
    history: Array<{ role: 'user' | 'assistant'; text: string }>;
    userText: string;
    /** UI locale; default product locale (en) */
    locale?: SupportedLocale | string | null;
  }): AsyncGenerator<HengStreamEvent, { assistantText: string; monitorId: string | null }> {
    const provider = await this.resolveProvider();
    const locale: SupportedLocale = input.locale
      ? normalizeLocale(input.locale)
      : FALLBACK_APP_LOCALE;
    let monitorId = input.monitorId;
    const ctx: HengToolContext = {
      userId: input.userId,
      sessionId: input.sessionId,
      monitorId,
      locale,
      setMonitorId: (id) => {
        monitorId = id;
        ctx.monitorId = id;
      },
    };
    const maxTurns = loadHengRuntimeConfig().maxTurns;
    const hasSubject = userHasNamedSubject(input.history, input.userText);
    const linkedActive = Boolean(
      input.monitorId && Types.ObjectId.isValid(input.monitorId) && !input.linkedMonitorDeleted,
    );
    // Catalog/detail tools always on; create tools when intent or linked monitor
    const agent = new Agent({
      name: 'Heng',
      instructions: buildHengSystemPrompt(locale),
      model: provider.defaultModel,
      tools: this.tools.buildTools(ctx, {
        includeCreate: hasSubject || linkedActive,
        allowAskUser: hasSubject || linkedActive,
      }),
    });
    const deletedNote =
      input.linkedMonitorDeleted && input.monitorId
        ? hengDeletedMonitorSystemNote(locale, {
            title: input.linkedMonitorTitle ?? '',
            monitorId: input.monitorId,
          })
        : '';
    const linkedNote =
      !deletedNote && linkedActive
        ? await this.tools.buildLinkedMonitorSystemNote(
            input.userId,
            input.monitorId,
            locale,
          )
        : '';
    const transcript = [
      deletedNote || linkedNote,
      ...input.history.slice(-12).map((m) => `${m.role}: ${m.text}`),
      `user: ${input.userText}`,
    ]
      .filter(Boolean)
      .join('\n');
    const runner = this.buildRunner(provider);
    const abort = new AbortController();
    const result = await runner.run(agent, transcript, {
      maxTurns,
      stream: true,
      signal: abort.signal,
    });
    const pending = new Map<string, HengActivity>();
    let text = '';
    let stoppedForUser = false;
    try {
      for await (const event of result) {
        if (event.type === 'raw_model_stream_event') {
          const delta = textDeltaFromModelEvent(event.data);
          if (!delta) continue;
          text += delta;
          yield { type: 'delta', text: delta };
          continue;
        }
        if (event.type !== 'run_item_stream_event') continue;
        if (event.name === 'tool_called') {
          const item = toolCallItem(event.item);
          const asked = questionsFromAskUser(item);
          if (asked.length) yield { type: 'questions', questions: asked };
          const activity = activityFromToolCall(item);
          pending.set(activity.id, activity);
          yield { type: 'activity', activity };
          continue;
        }
        if (event.name === 'tool_output') {
          const item = toolCallItem(event.item);
          const raw = item.rawItem as { callId?: string; id?: string } | undefined;
          const id = String(raw?.callId ?? raw?.id ?? '');
          const previous =
            pending.get(id) ??
            [...pending.values()].reverse().find((row) => row.phase === 'start');
          const activity = activityFromToolOutput(item, previous, locale);
          if (previous) activity.id = previous.id;
          pending.set(activity.id, activity);
          yield { type: 'activity', activity };
          if (activity.tool === 'ask_user') {
            const asked = questionsFromToolOutput(item);
            if (asked.length) {
              yield { type: 'questions', questions: asked };
              stoppedForUser = true;
              abort.abort();
            }
          }
        }
      }
    } catch (error) {
      if (!stoppedForUser) throw error;
    }
    try {
      await result.completed;
    } catch (error) {
      if (!stoppedForUser) throw error;
    }
    if (result.error && !stoppedForUser) {
      throw result.error instanceof Error
        ? result.error
        : new Error(String(result.error));
    }
    if (!text.trim() && !stoppedForUser) {
      const fallback = String(result.finalOutput ?? '').trim().slice(0, 4000);
      if (fallback) {
        text = fallback;
        yield { type: 'delta', text: fallback };
      }
    }
    if (monitorId && !stoppedForUser) {
      try {
        const baseline = await this.tools.ensureCreationBaseline(
          input.userId,
          monitorId,
          input.sessionId,
          locale,
        );
        if (baseline) {
          const id = `organize-baseline-${monitorId}`.slice(0, 80);
          const activityBase = {
            id,
            tool: 'organize_baseline',
            query: '',
            url: '',
            links: [] as HengActivity['links'],
            entities: [] as HengActivity['entities'],
          };
          yield {
            type: 'activity',
            activity: { ...activityBase, phase: 'start', summary: '', ok: true },
          };
          yield {
            type: 'activity',
            activity: {
              ...activityBase,
              phase: 'done',
              summary: baseline.summary,
              ok: baseline.ok,
            },
          };
        }
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        this.logger.warn(
          `event=heng_baseline_fallback_failed monitorId=${monitorId} err=${msg.slice(0, 160)}`,
        );
      }
    }
    const assistantText =
      text.trim().slice(0, 4000) ||
      hengFallbackAssistantText(locale, stoppedForUser ? 'ask_choice' : 'continue');
    this.logger.log(
      `event=heng_session_turn sessionId=${input.sessionId} monitorId=${monitorId ?? ''} locale=${locale} streamed=1`,
    );
    return { assistantText, monitorId };
  }
}
