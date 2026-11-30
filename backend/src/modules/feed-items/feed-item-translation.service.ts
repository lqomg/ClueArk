import { createHash } from 'node:crypto';
import {
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { FeedItem, FeedItemDocument } from './schemas/feed-item.schema';
import {
  FeedItemTranslation,
  FeedItemTranslationDocument,
} from './schemas/feed-item-translation.schema';
import {
  PlainTextTranslation,
  PlainTextTranslationDocument,
} from './schemas/plain-text-translation.schema';
import { LlmRouterService } from '../llm/llm-router.service';
import {
  LOCALE_OUTPUT_LABEL,
  normalizeLocale,
  textLooksLikeLocale,
  type SupportedLocale,
} from '../../common/utils/locale.utils';
import {
  assessTranslationCompleteness,
  isTranslationComplete,
} from '../../common/utils/translation-completeness.util';

type TranslationJson = { title?: string; summary?: string };

type BatchTranslationItemJson = {
  id?: string;
  title?: string;
  summary?: string;
};

type BatchTranslationJson = {
  items?: BatchTranslationItemJson[];
};

export type TitleSummaryBatchInput = {
  id: string;
  title: string;
  summary: string;
};

export type TitleSummaryBatchResult = {
  id: string;
  title: string;
  summary: string;
};

/** Development read path: max batch size for cache misses (tunable constant). */
export const DEV_TITLE_SUMMARY_BATCH_SIZE = 25;

/**
 * Development/item title+summary translation system prompt.
 * Weak models: ASCII `"` in quotes breaks JSON; require corner quotes, full translation, no chain-of-thought.
 */
export function buildTitleSummaryTranslationSystemPrompt(
  kind: 'single' | 'batch',
): string {
  const format =
    kind === 'batch'
      ? '只返回 JSON：{"items":[{"id":"...","title":"...","summary":"..."}, ...]}。每条保持原 id，全部翻译，不要漏条。'
      : '只返回 JSON：{"title":"...","summary":"..."}。';
  return [
    '你把新闻/文章的标题和摘要译成指定语言。',
    format,
    '保持事实，不加评论。摘要长度与原文相近，必须译完整，禁止中途截断。',
    '引语一律用「」或『』包裹；JSON 字符串值内禁止出现未转义的英文双引号 "。',
    '专有名词可保留原文。不要输出思考过程、注释或 JSON 以外的任何文字。',
  ].join(' ');
}

export function hashPlainTextSource(source: string): string {
  return createHash('sha256').update(source).digest('hex');
}

@Injectable()
export class FeedItemTranslationService {
  constructor(
    @InjectModel(FeedItem.name) private readonly feedItemModel: Model<FeedItemDocument>,
    @InjectModel(FeedItemTranslation.name)
    private readonly translationModel: Model<FeedItemTranslationDocument>,
    @InjectModel(PlainTextTranslation.name)
    private readonly plainTextModel: Model<PlainTextTranslationDocument>,
    private readonly llmRouter: LlmRouterService,
  ) {}

  async getTranslation(
    feedItemId: string,
    localeRaw: string | undefined,
    opts?: { allowLiveLlm?: boolean },
  ): Promise<{ feedItemId: string; locale: SupportedLocale; title: string; summary: string; cached: boolean }> {
    if (!Types.ObjectId.isValid(feedItemId)) {
      throw new NotFoundException('feed_item_not_found');
    }
    const allowLiveLlm = opts?.allowLiveLlm !== false;
    const locale = normalizeLocale(localeRaw);
    const oid = new Types.ObjectId(feedItemId);

    const item = await this.feedItemModel.findById(oid).lean().exec();
    if (!item) throw new NotFoundException('feed_item_not_found');

    const cached = await this.translationModel
      .findOne({ feedItemId: oid, locale })
      .lean()
      .exec();
    if (cached) {
      const cachedTitle = String(cached.title ?? '').trim();
      const cachedSummary = String(cached.summary ?? '').trim();
      if (
        isTranslationComplete(
          {
            title: String(item.title ?? '').trim(),
            summary: String(item.summary ?? '').trim(),
          },
          { title: cachedTitle, summary: cachedSummary },
          locale,
        )
      ) {
        return {
          feedItemId,
          locale,
          title: cachedTitle,
          summary: cachedSummary,
          cached: true,
        };
      }
    }

    // Guests only read persisted cache; avoid language-header LLM storms
    if (!allowLiveLlm) {
      throw new UnauthorizedException('login_required_for_translation');
    }

    const targetLang = LOCALE_OUTPUT_LABEL[locale];
    const system = buildTitleSummaryTranslationSystemPrompt('single');
    const user = [
      `目标语言：${targetLang}`,
      `标题：${item.title}`,
      `摘要：${item.summary || '(empty)'}`,
    ].join('\n');

    if (!(await this.llmRouter.isTaskReady('feedItemTranslation'))) {
      throw new ServiceUnavailableException('llm_provider_not_available');
    }
    const { data: parsed, model } = await this.llmRouter.completeJsonForTask<TranslationJson>(
      'feedItemTranslation',
      system,
      user,
      { feedItemId, invocationContext: 'api' },
    );
    const srcTitle = String(item.title ?? '').trim();
    const srcSummary = String(item.summary ?? '').trim();
    const title = String(parsed.title ?? srcTitle).trim().slice(0, 500) || srcTitle;
    const summary =
      String(parsed.summary ?? srcSummary).trim().slice(0, 50000) || srcSummary;
    const completeness = assessTranslationCompleteness(
      { title: srcTitle, summary: srcSummary },
      { title, summary },
      locale,
    );
    if (!completeness.ok) {
      // Partial translation not stored; fall back to source to avoid cache pollution
      return {
        feedItemId,
        locale,
        title: srcTitle,
        summary: srcSummary,
        cached: false,
      };
    }

    await this.translationModel.updateOne(
      { feedItemId: oid, locale },
      { $set: { feedItemId: oid, locale, title, summary, model } },
      { upsert: true },
    );

    return { feedItemId, locale, title, summary, cached: false };
  }

  /**
   * Short text translation (alert quotes, development backfill, etc.) via feedItemTranslation task.
   * Persistent cache by contentHash+locale; skip LLM when text already matches target locale.
   */
  async translatePlainText(
    text: string,
    localeRaw: string | undefined,
    opts?: { invocationContext?: 'api' | 'job' | 'internal'; userId?: string; monitorId?: string },
  ): Promise<{ text: string; locale: SupportedLocale; model: string; cached?: boolean }> {
    const locale = normalizeLocale(localeRaw);
    const source = text.trim().slice(0, 4000);
    if (!source) {
      return { text: '', locale, model: '', cached: true };
    }
    if (textLooksLikeLocale(source, locale)) {
      return { text: source, locale, model: '', cached: true };
    }

    const contentHash = hashPlainTextSource(source);
    const cached = await this.plainTextModel.findOne({ contentHash, locale }).lean().exec();
    const cachedText = String(cached?.text ?? '').trim().slice(0, 4000);
    if (cachedText && textLooksLikeLocale(cachedText, locale)) {
      return {
        text: cachedText,
        locale,
        model: String(cached?.model ?? ''),
        cached: true,
      };
    }

    if (!(await this.llmRouter.isTaskReady('feedItemTranslation'))) {
      throw new ServiceUnavailableException('llm_provider_not_available');
    }

    let { text: out, model: modelStr } = await this.requestPlainTextTranslation(
      source,
      locale,
      opts,
      false,
    );
    if (!textLooksLikeLocale(out, locale)) {
      const retried = await this.requestPlainTextTranslation(source, locale, opts, true);
      out = retried.text;
      modelStr = retried.model;
    }
    if (!textLooksLikeLocale(out, locale)) {
      return { text: out || source, locale, model: modelStr, cached: false };
    }

    await this.plainTextModel
      .updateOne(
        { contentHash, locale },
        { $set: { contentHash, locale, text: out, model: modelStr } },
        { upsert: true },
      )
      .exec();
    return { text: out, locale, model: modelStr, cached: false };
  }

  private pickPlainTextFromJson(
    parsed: TranslationJson,
    source: string,
    locale: SupportedLocale,
  ): string {
    const title = String(parsed.title ?? '').trim();
    const summary = String(parsed.summary ?? '').trim();
    if (title && textLooksLikeLocale(title, locale)) return title.slice(0, 4000);
    if (summary && textLooksLikeLocale(summary, locale)) return summary.slice(0, 4000);
    return (title || summary || source).slice(0, 4000);
  }

  private async requestPlainTextTranslation(
    source: string,
    locale: SupportedLocale,
    opts: { invocationContext?: 'api' | 'job' | 'internal'; userId?: string; monitorId?: string } | undefined,
    strict: boolean,
  ): Promise<{ text: string; model: string }> {
    const targetLang = LOCALE_OUTPUT_LABEL[locale];
    const system = strict
      ? [
          '你把监控告警/新闻短文本译成指定语言。',
          `必须输出${targetLang}，禁止整段返回原文语言。专有名词可保留原文。`,
          '只返回 JSON：{"title":"...","summary":""}。',
          '全文放在 title；title 为空时才用 summary。',
          '保持事实，不加评论。',
        ].join(' ')
      : [
          '你把监控告警/新闻短文本译成指定语言。',
          '只返回 JSON：{"title":"...","summary":""}。',
          '全文放在 title，summary 留空。',
          '保持事实和规范专有名词，不加评论。',
        ].join(' ');
    const user = [`目标语言：${targetLang}`, `文本：${source}`].join('\n');
    const { data: parsed, model } = await this.llmRouter.completeJsonForTask<TranslationJson>(
      'feedItemTranslation',
      system,
      user,
      {
        invocationContext: opts?.invocationContext ?? 'job',
        userId: opts?.userId,
        monitorId: opts?.monitorId,
      },
    );
    return { text: this.pickPlainTextFromJson(parsed, source, locale), model: String(model ?? '') };
  }

  /**
   * Single call to translate title+summary (development read path). No separate cache — caller writes development_translations.
   */
  async translateTitleSummary(
    title: string,
    summary: string,
    localeRaw: string | undefined,
    opts?: { invocationContext?: 'api' | 'job' | 'internal'; userId?: string; monitorId?: string },
  ): Promise<{ title: string; summary: string; locale: SupportedLocale; model: string }> {
    const locale = normalizeLocale(localeRaw);
    const srcTitle = title.trim().slice(0, 500);
    const srcSummary = summary.trim().slice(0, 4000);
    if (!srcTitle && !srcSummary) {
      return { title: '', summary: '', locale, model: '' };
    }

    const titleDone = !srcTitle || textLooksLikeLocale(srcTitle, locale);
    const summaryDone = !srcSummary || textLooksLikeLocale(srcSummary, locale);
    if (titleDone && summaryDone) {
      return { title: srcTitle, summary: srcSummary, locale, model: '' };
    }

    if (!(await this.llmRouter.isTaskReady('feedItemTranslation'))) {
      throw new ServiceUnavailableException('llm_provider_not_available');
    }
    const targetLang = LOCALE_OUTPUT_LABEL[locale];
    const system = buildTitleSummaryTranslationSystemPrompt('single');
    const user = [
      `目标语言：${targetLang}`,
      `标题：${srcTitle || '(empty)'}`,
      `摘要：${srcSummary || '(empty)'}`,
    ].join('\n');
    const { data: parsed, model } = await this.llmRouter.completeJsonForTask<TranslationJson>(
      'feedItemTranslation',
      system,
      user,
      {
        invocationContext: opts?.invocationContext ?? 'api',
        userId: opts?.userId,
        monitorId: opts?.monitorId,
      },
    );
    const nextTitle = String(parsed.title ?? srcTitle).trim().slice(0, 500) || srcTitle;
    const nextSummary =
      String(parsed.summary ?? srcSummary).trim().slice(0, 4000) || srcSummary;
    if (
      !isTranslationComplete(
        { title: srcTitle, summary: srcSummary },
        { title: nextTitle, summary: nextSummary },
        locale,
      )
    ) {
      return { title: srcTitle, summary: srcSummary, locale, model: String(model ?? '') };
    }
    return {
      title: nextTitle,
      summary: nextSummary,
      locale,
      model: String(model ?? ''),
    };
  }

  /**
   * Single call to translate many title+summary rows (development read batch).
   * No separate cache — caller writes development_translations.
   * Returns map id → translation; missing ids when LLM omits rows (caller falls back to source).
   */
  async translateTitleSummaryBatch(
    items: TitleSummaryBatchInput[],
    localeRaw: string | undefined,
    opts?: { invocationContext?: 'api' | 'job' | 'internal'; userId?: string; monitorId?: string },
  ): Promise<{
    byId: Map<string, TitleSummaryBatchResult>;
    locale: SupportedLocale;
    model: string;
  }> {
    const locale = normalizeLocale(localeRaw);
    const byId = new Map<string, TitleSummaryBatchResult>();
    const normalized = items
      .map((it) => ({
        id: String(it.id ?? '').trim(),
        title: String(it.title ?? '').trim().slice(0, 500),
        summary: String(it.summary ?? '').trim().slice(0, 4000),
      }))
      .filter((it) => it.id && (it.title || it.summary));

    if (!normalized.length) {
      return { byId, locale, model: '' };
    }

    // Already target-locale: fill map directly, skip LLM
    const needLlm: TitleSummaryBatchInput[] = [];
    for (const it of normalized) {
      const titleDone = !it.title || textLooksLikeLocale(it.title, locale);
      const summaryDone = !it.summary || textLooksLikeLocale(it.summary, locale);
      if (titleDone && summaryDone) {
        byId.set(it.id, { id: it.id, title: it.title, summary: it.summary });
      } else {
        needLlm.push(it);
      }
    }
    if (!needLlm.length) {
      return { byId, locale, model: '' };
    }

    if (!(await this.llmRouter.isTaskReady('feedItemTranslation'))) {
      throw new ServiceUnavailableException('llm_provider_not_available');
    }

    const targetLang = LOCALE_OUTPUT_LABEL[locale];
    const system = buildTitleSummaryTranslationSystemPrompt('batch');
    const payload = needLlm.map((it) => ({
      id: it.id,
      title: it.title || '(empty)',
      summary: it.summary || '(empty)',
    }));
    const user = [
      `目标语言：${targetLang}`,
      `条目（${needLlm.length}）：`,
      JSON.stringify(payload),
    ].join('\n');

    const { data: parsed, model } = await this.llmRouter.completeJsonForTask<BatchTranslationJson>(
      'feedItemTranslation',
      system,
      user,
      {
        invocationContext: opts?.invocationContext ?? 'api',
        userId: opts?.userId,
        monitorId: opts?.monitorId,
      },
      { schemaKey: 'feedItemTranslationBatch' },
    );

    const modelStr = String(model ?? '');
    const srcById = new Map(needLlm.map((it) => [it.id, it]));
    const rows = Array.isArray(parsed?.items) ? parsed.items : [];
    for (const row of rows) {
      const id = String(row?.id ?? '').trim();
      if (!id || !srcById.has(id) || byId.has(id)) continue;
      const src = srcById.get(id)!;
      const title = String(row.title ?? src.title).trim().slice(0, 500) || src.title;
      const summary = String(row.summary ?? src.summary).trim().slice(0, 4000) || src.summary;
      // Partial translation omitted from map → caller uses source, skips development_translations
      if (
        !isTranslationComplete(
          { title: src.title, summary: src.summary },
          { title, summary },
          locale,
        )
      ) {
        continue;
      }
      byId.set(id, { id, title, summary });
    }

    return { byId, locale, model: modelStr };
  }
}
