import { createHash } from 'crypto';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  DEV_TITLE_SUMMARY_BATCH_SIZE,
  FeedItemTranslationService,
  type TitleSummaryBatchInput,
} from '../../feed-items/feed-item-translation.service';
import {
  normalizeLocale,
  textLooksLikeLocale,
  type SupportedLocale,
} from '../../../common/utils/locale.utils';
import {
  assessTranslationCompleteness,
  isTranslationComplete,
} from '../../../common/utils/translation-completeness.util';
import { LoggerService } from '../../logger';
import type { DevelopmentListItem } from './developments.service';
import {
  DevelopmentTranslation,
  DevelopmentTranslationDocument,
} from './schemas/development-translation.schema';

export type LocalizableDevelopmentText = Pick<DevelopmentListItem, 'id' | 'title' | 'summary'> & {
  locale?: string;
};

export type LocalizationContext = {
  userId?: string;
  monitorId?: string;
  invocationContext?: 'api' | 'job';
};

type LocalizedPair = { title: string; summary: string };

/** 批间并发上限：多批未命中时并行打 LLM，控制延迟与限流 */
const DEV_LOCALIZE_BATCH_CONCURRENCY = 2;

export function hashDevelopmentSourceText(title: string, summary: string): string {
  return createHash('sha256').update(`${title}\n${summary}`).digest('hex').slice(0, 32);
}

/**
 * 入库 locale 是否声称与用户语言一致。
 * 注意：LLM 常忽略 locale 指令写成英文却仍标 zh-CN，故读路径不得仅凭此跳过翻译，
 * 必须再经 textLooksLikeLocale 核对正文脚本。
 */
export function storedDevelopmentLocaleMatchesUser(
  storedRaw: string | null | undefined,
  userLocale: SupportedLocale,
): boolean {
  const raw = String(storedRaw ?? '').trim();
  if (!raw) return false;
  return normalizeLocale(raw) === userLocale;
}

/** 正文脚本已像目标语言：可跳过翻译（与入库 locale 声明无关）。 */
export function developmentTextLooksLocalized(
  title: string,
  summary: string,
  locale: SupportedLocale,
): boolean {
  const srcTitle = String(title ?? '').trim();
  const srcSummary = String(summary ?? '').trim();
  return (
    (!srcTitle || textLooksLikeLocale(srcTitle, locale)) &&
    (!srcSummary || textLooksLikeLocale(srcSummary, locale))
  );
}

@Injectable()
export class DevelopmentsReadLocalizationService {
  private readonly logger: LoggerService;

  constructor(
    @InjectModel(DevelopmentTranslation.name)
    private readonly translationModel: Model<DevelopmentTranslationDocument>,
    private readonly translations: FeedItemTranslationService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(DevelopmentsReadLocalizationService.name);
  }

  async localizeDevelopments<T extends LocalizableDevelopmentText>(
    items: T[],
    localeRaw: string,
    ctx: LocalizationContext = {},
    opts?: { waitForLlm?: boolean },
  ): Promise<T[]> {
    const locale = normalizeLocale(localeRaw);
    if (!items.length) return items;

    const localizedById = await this.localizePairsById(
      items.map((item) => ({
        id: item.id,
        title: item.title,
        summary: item.summary,
        storedLocale: item.locale,
        cacheAsDevelopmentId: true,
      })),
      locale,
      ctx,
      { waitForLlm: opts?.waitForLlm !== false },
    );

    return items.map((item) => {
      const hit = localizedById.get(item.id);
      if (!hit) return item;
      return { ...item, title: hit.title, summary: hit.summary };
    });
  }

  private async localizePairsById(
    pairs: Array<{
      id: string;
      title: string;
      summary: string;
      storedLocale?: string;
      cacheAsDevelopmentId: boolean;
    }>,
    locale: SupportedLocale,
    ctx: LocalizationContext,
    opts?: { waitForLlm?: boolean },
  ): Promise<Map<string, LocalizedPair>> {
    const out = new Map<string, LocalizedPair>();
    if (!pairs.length) return out;

    const needCacheLookup: typeof pairs = [];
    for (const pair of pairs) {
      const srcTitle = String(pair.title ?? '').trim();
      const srcSummary = String(pair.summary ?? '').trim();
      // 仅当正文脚本已像目标语言才跳过；勿轻信 stored locale（作者语 ≠ 实际成文语）
      if (developmentTextLooksLocalized(srcTitle, srcSummary, locale)) {
        out.set(pair.id, { title: srcTitle, summary: srcSummary });
        continue;
      }
      if (storedDevelopmentLocaleMatchesUser(pair.storedLocale, locale)) {
        this.logger.warn(
          `event=dev_localize_locale_lie developmentId=${pair.id} storedLocale=${String(pair.storedLocale ?? '')} viewerLocale=${locale}`,
        );
      }
      if (pair.cacheAsDevelopmentId && Types.ObjectId.isValid(pair.id)) {
        needCacheLookup.push({ ...pair, title: srcTitle, summary: srcSummary });
      } else {
        // 无线程级持久缓存：直接进入 LLM 批
        needCacheLookup.push({
          ...pair,
          title: srcTitle,
          summary: srcSummary,
          cacheAsDevelopmentId: false,
        });
      }
    }

    const cacheable = needCacheLookup.filter(
      (p) => p.cacheAsDevelopmentId && Types.ObjectId.isValid(p.id),
    );
    if (cacheable.length) {
      const oids = cacheable.map((p) => new Types.ObjectId(p.id));
      const cachedRows = await this.translationModel
        .find({ developmentId: { $in: oids }, locale })
        .select({ developmentId: 1, title: 1, summary: 1, sourceHash: 1 })
        .lean()
        .exec();
      const cachedByDevId = new Map(
        cachedRows.map((row) => [String(row.developmentId), row] as const),
      );
      for (const pair of cacheable) {
        const cached = cachedByDevId.get(pair.id);
        if (!cached) continue;
        const cachedHash = String(cached.sourceHash ?? '').trim();
        if (!cachedHash || cachedHash !== hashDevelopmentSourceText(pair.title, pair.summary)) {
          continue;
        }
        const title = String(cached.title ?? pair.title).slice(0, 500);
        const summary = String(cached.summary ?? pair.summary).slice(0, 4000);
        const completeness = assessTranslationCompleteness(
          { title: pair.title, summary: pair.summary },
          { title, summary },
          locale,
        );
        if (completeness.ok === false) {
          // 存量半截缓存视为未命中，触发重译；不直接展示残片
          this.logger.warn(
            `event=dev_localize_cache_incomplete developmentId=${pair.id} locale=${locale} reasons=${completeness.reasons.join(',')}`,
          );
          continue;
        }
        out.set(pair.id, { title, summary });
      }
    }

    const needLlm = needCacheLookup.filter((p) => !out.has(p.id));
    if (!needLlm.length) return out;
    if (opts?.waitForLlm === false) return out;

    const batches: TitleSummaryBatchInput[][] = [];
    for (let i = 0; i < needLlm.length; i += DEV_TITLE_SUMMARY_BATCH_SIZE) {
      batches.push(
        needLlm.slice(i, i + DEV_TITLE_SUMMARY_BATCH_SIZE).map((p) => ({
          id: p.id,
          title: p.title,
          summary: p.summary,
        })),
      );
    }

    const pairMeta = new Map(needLlm.map((p) => [p.id, p]));

    for (let i = 0; i < batches.length; i += DEV_LOCALIZE_BATCH_CONCURRENCY) {
      const slice = batches.slice(i, i + DEV_LOCALIZE_BATCH_CONCURRENCY);
      await Promise.all(
        slice.map(async (batch) => {
          try {
            const { byId, model } = await this.translations.translateTitleSummaryBatch(
              batch,
              locale,
              {
                invocationContext: ctx.invocationContext ?? 'api',
                userId: ctx.userId,
                monitorId: ctx.monitorId,
              },
            );
            const writes: Array<{
              updateOne: {
                filter: { developmentId: Types.ObjectId; locale: SupportedLocale };
                update: { $set: Record<string, unknown> };
                upsert: true;
              };
            }> = [];
            for (const src of batch) {
              const translated = byId.get(src.id);
              if (
                translated &&
                isTranslationComplete(
                  { title: src.title, summary: src.summary },
                  { title: translated.title, summary: translated.summary },
                  locale,
                )
              ) {
                out.set(src.id, {
                  title: translated.title,
                  summary: translated.summary,
                });
                const meta = pairMeta.get(src.id);
                if (meta?.cacheAsDevelopmentId && Types.ObjectId.isValid(src.id)) {
                  writes.push({
                    updateOne: {
                      filter: {
                        developmentId: new Types.ObjectId(src.id),
                        locale,
                      },
                      update: {
                        $set: {
                          developmentId: new Types.ObjectId(src.id),
                          locale,
                          title: translated.title.slice(0, 500),
                          summary: translated.summary.slice(0, 4000),
                          model,
                          sourceHash: hashDevelopmentSourceText(src.title, src.summary),
                        },
                      },
                      upsert: true,
                    },
                  });
                }
              } else {
                // LLM 漏条或半截译文：回退原文，不写缓存
                if (translated) {
                  const bad = assessTranslationCompleteness(
                    { title: src.title, summary: src.summary },
                    { title: translated.title, summary: translated.summary },
                    locale,
                  );
                  if (bad.ok === false) {
                    this.logger.warn(
                      `event=dev_localize_incomplete developmentId=${src.id} locale=${locale} reasons=${bad.reasons.join(',')}`,
                    );
                  }
                }
                out.set(src.id, { title: src.title, summary: src.summary });
              }
            }
            if (writes.length) {
              await this.translationModel.bulkWrite(writes, { ordered: false });
            }
          } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            this.logger.warn(
              `event=dev_localize_batch_fail locale=${locale} size=${batch.length} err=${msg}`,
            );
            for (const src of batch) {
              out.set(src.id, { title: src.title, summary: src.summary });
            }
          }
        }),
      );
    }

    return out;
  }
}
