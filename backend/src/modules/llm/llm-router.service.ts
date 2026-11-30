import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import IORedis from 'ioredis';
import { LlmProvidersService } from '../llm-providers/llm-providers.service';
import type { LlmCompletionOptions, LlmJsonSchemaKey } from './llm-json-schema.types';
import {
  getEnvLlmTaskRoute,
  resolveEnvProviderSlugsForTask,
} from './llm-env.config';
import { isLlmTaskThinkingOn, type LlmTaskKind } from './llm-task.types';
import type { LlmCallContext } from './llm-call-context.types';
import { getLlmJsonSchema } from './llm-task-json-schemas';
import { LlmCallLogService } from './llm-call-log.service';
import { buildLlmJobCallMeta } from './llm-job-meta.util';
import { LlmTaskError } from './llm-task.error';
import { parseJsonContent } from './llm-json.util';
import {
  completeOpenAiCompatibleChatRaw,
  type OpenAiChatCallOptions,
} from './openai-compatible-chat.util';
import type { ResolvedLlmProvider } from '../llm-providers/llm-providers.service';

export type LlmCompletionResult<T> = {
  data: T;
  model: string;
  providerSlug: string;
  callLogId: string;
  latencyMs: number;
};

export class LlmRateLimitError extends Error {
  constructor(public readonly providerSlug: string) {
    super(`LLM rate limit exceeded for provider: ${providerSlug}`);
    this.name = 'LlmRateLimitError';
  }
}

@Injectable()
export class LlmRouterService {
  private readonly logger = new Logger(LlmRouterService.name);
  private redis: IORedis | null = null;

  constructor(
    private readonly providers: LlmProvidersService,
    private readonly config: ConfigService,
    private readonly callLogs: LlmCallLogService,
  ) {}

  private getRedis(): IORedis | null {
    if (this.redis) return this.redis;
    const url = this.config.get<string>('REDIS_URL')?.trim();
    if (!url) return null;
    this.redis = new IORedis(url, { maxRetriesPerRequest: 1, lazyConnect: true });
    return this.redis;
  }

  /** Tasks share primary → fallback (env-configured providers) */
  resolveProviderSlugsForTask(_task: LlmTaskKind): string[] {
    return resolveEnvProviderSlugsForTask();
  }

  async isTaskReady(task: LlmTaskKind): Promise<boolean> {
    const slugs = this.resolveProviderSlugsForTask(task);
    if (!slugs.length) return false;
    for (const slug of slugs) {
      if (await this.providers.isProviderEnabledWithKey(slug)) return true;
    }
    return false;
  }

  private async acquireRateLimit(slug: string, rpmLimit: number | null): Promise<void> {
    if (!rpmLimit || rpmLimit <= 0) return;
    const redis = this.getRedis();
    if (!redis) {
      this.logger.warn(`LLM RPM limit skipped (no Redis) provider=${slug}`);
      return;
    }
    try {
      if (redis.status !== 'ready') await redis.connect();
      const bucket = Math.floor(Date.now() / 60_000);
      const key = `clueark:llm_rpm:${slug}:${bucket}`;
      const count = await redis.incr(key);
      if (count === 1) await redis.expire(key, 120);
      if (count > rpmLimit) {
        throw new LlmRateLimitError(slug);
      }
    } catch (e) {
      if (e instanceof LlmRateLimitError) throw e;
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.warn(`LLM RPM check failed provider=${slug}: ${msg}`);
    }
  }

  private chatOptions(
    provider: {
      baseUrl: string;
      apiKey: string;
      defaultModel: string;
      temperature: number;
      supportsJsonObject: boolean;
      supportsJsonSchema: boolean;
      maxTokens: number | null;
    },
    model: string,
    system: string,
    user: string,
    schemaKey: LlmJsonSchemaKey,
    thinkingEnabled: boolean,
  ): OpenAiChatCallOptions {
    const key = schemaKey;
    return {
      baseUrl: provider.baseUrl,
      apiKey: provider.apiKey,
      model,
      system,
      user,
      temperature: provider.temperature,
      supportsJsonObject: provider.supportsJsonObject,
      supportsJsonSchema: provider.supportsJsonSchema,
      jsonSchema: getLlmJsonSchema(key),
      maxTokens: provider.maxTokens,
      disableThinking: !thinkingEnabled,
    };
  }

  async completeJsonForTask<T>(
    task: LlmTaskKind,
    system: string,
    user: string,
    context?: LlmCallContext,
    options?: LlmCompletionOptions,
  ): Promise<LlmCompletionResult<T>> {
    const slugs = this.resolveProviderSlugsForTask(task);
    if (!slugs.length) {
      this.logger.error(`LLM task ${task} has no providerSlug configured`);
      throw new ServiceUnavailableException('llm_task_not_configured');
    }

    let lastError: unknown = null;
    for (let i = 0; i < slugs.length; i++) {
      const providerSlug = slugs[i];
      const provider = await this.providers.resolveBySlug(providerSlug);
      if (!provider) {
        this.logger.warn(`LLM provider not available: ${providerSlug} (task=${task})`);
        if (i === slugs.length - 1 && !lastError) {
          lastError = new ServiceUnavailableException('llm_provider_not_available');
        }
        continue;
      }

      try {
        return await this.completeJsonWithProviderRetryingInvalidJson<T>(
          task,
          providerSlug,
          provider,
          system,
          user,
          context,
          options,
        );
      } catch (e) {
        lastError = e;
        if (i < slugs.length - 1) {
          const msg = e instanceof Error ? e.message : String(e);
          this.logger.warn(
            `LLM fallback task=${task} provider=${providerSlug} failed: ${msg}; trying ${slugs[i + 1]}`,
          );
        }
      }
    }

    if (lastError instanceof ServiceUnavailableException || lastError instanceof LlmTaskError) {
      throw lastError;
    }
    if (lastError instanceof Error) throw lastError;
    throw new ServiceUnavailableException('llm_provider_not_available');
  }

  /**
   * Unparseable JSON is model jitter, not provider failure: retry once on the same provider before giving up,
   * so one bad output does not fail the whole job. Network/HTTP failures are not retried here (cross-provider fallback handles them).
   */
  private async completeJsonWithProviderRetryingInvalidJson<T>(
    task: LlmTaskKind,
    providerSlug: string,
    provider: ResolvedLlmProvider,
    system: string,
    user: string,
    context?: LlmCallContext,
    options?: LlmCompletionOptions,
  ): Promise<LlmCompletionResult<T>> {
    try {
      return await this.completeJsonWithProvider<T>(task, providerSlug, provider, system, user, context, options);
    } catch (e) {
      if (!(e instanceof LlmTaskError) || e.kind !== 'json_invalid') throw e;
      this.logger.warn(`LLM json_invalid task=${task} provider=${providerSlug}; retrying once`);
      return this.completeJsonWithProvider<T>(task, providerSlug, provider, system, user, context, options);
    }
  }

  private async completeJsonWithProvider<T>(
    task: LlmTaskKind,
    providerSlug: string,
    provider: ResolvedLlmProvider,
    system: string,
    user: string,
    context?: LlmCallContext,
    options?: LlmCompletionOptions,
  ): Promise<LlmCompletionResult<T>> {
    const taskRoute = getEnvLlmTaskRoute(task);
    const model = (taskRoute.model?.trim() || provider.defaultModel).trim();
    await this.acquireRateLimit(providerSlug, provider.rpmLimit);

    const started = Date.now();
    const schemaKey = options?.schemaKey ?? task;
    // Baseline clustering is huge → fixed JSON: thinking often fills max_tokens, empty content.
    const thinkingEnabled =
      schemaKey === 'baselineDevelopments' ||
      schemaKey === 'baselineCatchupDevelopments'
        ? false
        : isLlmTaskThinkingOn(taskRoute);
    const chatOpts = this.chatOptions(provider, model, system, user, schemaKey, thinkingEnabled);
    let rawText = '';

    try {
      const raw = await completeOpenAiCompatibleChatRaw(chatOpts);
      rawText = raw.rawText;
      const latencyMs = Date.now() - started;

      let data: T;
      try {
        data = parseJsonContent(rawText) as T;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        const callLogId = await this.callLogs.record({
          task,
          status: 'json_invalid',
          providerSlug,
          model,
          latencyMs,
          system,
          user,
          rawResponse: rawText,
          errorMessage: msg,
          context,
        });
        const callMeta = buildLlmJobCallMeta({
          task,
          providerSlug,
          model,
          callLogId,
          latencyMs,
          ok: false,
        });
        throw new LlmTaskError(`LLM JSON 解析失败: ${msg}`, callMeta, 'json_invalid');
      }

      const callLogId = await this.callLogs.record({
        task,
        status: 'succeeded',
        providerSlug,
        model,
        latencyMs,
        system,
        user,
        rawResponse: rawText,
        context,
      });

      return { data, model, providerSlug, callLogId, latencyMs };
    } catch (e) {
      if (e instanceof LlmTaskError) throw e;

      const latencyMs = Date.now() - started;
      const msg = e instanceof Error ? e.message : String(e);
      let callLogId = '';
      try {
        callLogId = await this.callLogs.record({
          task,
          status: 'failed',
          providerSlug,
          model,
          latencyMs,
          system,
          user,
          rawResponse: rawText,
          errorMessage: msg,
          context,
        });
      } catch (logErr) {
        const logMsg = logErr instanceof Error ? logErr.message : String(logErr);
        this.logger.warn(`LLM call log write failed task=${task}: ${logMsg}`);
      }

      if (e instanceof LlmRateLimitError) throw new ServiceUnavailableException('llm_rate_limited');
      this.logger.warn(`LLM call failed task=${task} provider=${providerSlug}: ${msg}`);

      if (callLogId) {
        const callMeta = buildLlmJobCallMeta({
          task,
          providerSlug,
          model,
          callLogId,
          latencyMs,
          ok: false,
        });
        throw new LlmTaskError(msg, callMeta);
      }
      throw e;
    }
  }
}
