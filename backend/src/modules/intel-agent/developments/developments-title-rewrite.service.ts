import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  MonitorDevelopment,
  MonitorDevelopmentDocument,
} from './schemas/monitor-development.schema';
import {
  DevelopmentTranslation,
  DevelopmentTranslationDocument,
} from './schemas/development-translation.schema';
import { FeedItem, FeedItemDocument } from '../../feed-items/schemas/feed-item.schema';
import { LlmRouterService } from '../../llm/llm-router.service';
import {
  FALLBACK_APP_LOCALE,
  LOCALE_OUTPUT_LABEL,
  normalizeLocale,
  type SupportedLocale,
} from '../../../common/utils/locale.utils';
import { developmentTitleLengthRule } from '../alert/development-title-length.util';
import {
  needsDevelopmentSummaryRewrite,
  needsDevelopmentTitleRewrite,
} from './development-title-rewrite.util';
import { LoggerService } from '../../logger';

export type DevelopmentsTitleRewriteOptions = {
  dryRun?: boolean;
  limit?: number;
  delayMs?: number;
  /** Process only these development ids (skip scan heuristics) */
  ids?: string[];
};

export type DevelopmentsTitleRewriteResult = {
  scanned: number;
  needed: number;
  updated: number;
  skipped: number;
  failed: number;
};

type RewriteJson = {
  title?: string;
  summary?: string;
};

@Injectable()
export class DevelopmentsTitleRewriteService {
  private readonly logger: LoggerService;

  constructor(
    @InjectModel(MonitorDevelopment.name)
    private readonly developmentModel: Model<MonitorDevelopmentDocument>,
    @InjectModel(DevelopmentTranslation.name)
    private readonly translationModel: Model<DevelopmentTranslationDocument>,
    @InjectModel(FeedItem.name)
    private readonly feedItemModel: Model<FeedItemDocument>,
    private readonly llm: LlmRouterService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(DevelopmentsTitleRewriteService.name);
  }

  async run(opts: DevelopmentsTitleRewriteOptions = {}): Promise<DevelopmentsTitleRewriteResult> {
    const dryRun = Boolean(opts.dryRun);
    const limit = Math.max(0, opts.limit ?? 0);
    const delayMs = Math.max(0, opts.delayMs ?? 400);
    const onlyIds = (opts.ids ?? [])
      .map((id) => String(id ?? '').trim())
      .filter((id) => Types.ObjectId.isValid(id));

    const filter =
      onlyIds.length > 0
        ? { _id: { $in: onlyIds.map((id) => new Types.ObjectId(id)) } }
        : {};

    const cursor = this.developmentModel
      .find(filter)
      .sort({ createdAt: 1 })
      .select({
        title: 1,
        summary: 1,
        locale: 1,
        userId: 1,
        monitorId: 1,
        primaryEvidenceItemId: 1,
        evidenceItemIds: 1,
      })
      .lean()
      .cursor();

    const result: DevelopmentsTitleRewriteResult = {
      scanned: 0,
      needed: 0,
      updated: 0,
      skipped: 0,
      failed: 0,
    };

    const ready = await this.llm.isTaskReady('feedItemTranslation');
    if (!ready && !dryRun) {
      throw new Error('llm_task_feedItemTranslation_not_ready');
    }

    for await (const row of cursor) {
      if (limit > 0 && result.needed >= limit) break;
      result.scanned += 1;
      const id = String(row._id);
      const title = String(row.title ?? '').trim();
      const summary = String(row.summary ?? '').trim();
      const force = onlyIds.length > 0;
      const titleBad = force || needsDevelopmentTitleRewrite(title);
      const summaryBad = needsDevelopmentSummaryRewrite(summary);
      if (!titleBad && !summaryBad) {
        result.skipped += 1;
        continue;
      }

      result.needed += 1;
      const locale = normalizeLocale(String(row.locale ?? FALLBACK_APP_LOCALE));
      if (dryRun) {
        this.logger.log(
          `event=dev_title_rewrite_dry id=${id} titleLen=${title.length} summaryBad=${summaryBad} locale=${locale}`,
        );
        continue;
      }

      try {
        const evidenceText = await this.loadEvidenceContext(row);
        const rewritten = await this.rewriteOne({
          locale,
          title,
          summary,
          evidenceText,
          rewriteSummary: summaryBad || !summary,
          monitorId: String(row.monitorId ?? ''),
          userId: String(row.userId ?? ''),
        });
        const nextTitle = rewritten.title.slice(0, 300);
        const nextSummary = rewritten.summary.slice(0, 4000);
        if (!nextTitle || !nextSummary) {
          throw new Error('rewrite_missing_title_or_summary');
        }
        if (needsDevelopmentTitleRewrite(nextTitle)) {
          throw new Error(`rewrite_still_bad titleLen=${nextTitle.length}`);
        }
        const hardCap = titleHardCap(locale);
        if (nextTitle.length > hardCap) {
          throw new Error(`rewrite_over_cap titleLen=${nextTitle.length} cap=${hardCap}`);
        }

        await this.developmentModel
          .updateOne(
            { _id: row._id },
            {
              $set: {
                title: nextTitle,
                summary: nextSummary,
              },
            },
          )
          .exec();
        await this.translationModel.deleteMany({ developmentId: row._id }).exec();
        result.updated += 1;
        this.logger.log(
          `event=dev_title_rewrite_ok id=${id} before=${title.length} after=${nextTitle.length}`,
        );
        if (delayMs > 0) await sleep(delayMs);
      } catch (e) {
        result.failed += 1;
        const msg = e instanceof Error ? e.message : String(e);
        this.logger.warn(`event=dev_title_rewrite_fail id=${id} err=${msg}`);
      }
    }

    this.logger.log(
      `event=dev_title_rewrite_done scanned=${result.scanned} needed=${result.needed} updated=${result.updated} skipped=${result.skipped} failed=${result.failed} dryRun=${dryRun}`,
    );
    return result;
  }

  private async loadEvidenceContext(row: {
    primaryEvidenceItemId?: Types.ObjectId | null;
    evidenceItemIds?: Types.ObjectId[];
  }): Promise<string> {
    const ids: Types.ObjectId[] = [];
    if (row.primaryEvidenceItemId) ids.push(row.primaryEvidenceItemId);
    for (const id of row.evidenceItemIds ?? []) {
      if (id && !ids.some((x) => String(x) === String(id))) ids.push(id);
    }
    if (!ids.length) return '';
    const items = await this.feedItemModel
      .find({ _id: { $in: ids.slice(0, 3) } })
      .select({ title: 1, summary: 1 })
      .lean()
      .exec();
    return items
      .map((it) => {
        const t = String(it.title ?? '').trim().slice(0, 500);
        const s = String(it.summary ?? '').trim().slice(0, 1500);
        return [t, s].filter(Boolean).join('\n');
      })
      .filter(Boolean)
      .join('\n---\n')
      .slice(0, 4500);
  }

  private async rewriteOne(input: {
    locale: SupportedLocale;
    title: string;
    summary: string;
    evidenceText: string;
    rewriteSummary: boolean;
    monitorId: string;
    userId: string;
  }): Promise<{ title: string; summary: string }> {
    const lang = LOCALE_OUTPUT_LABEL[input.locale];
    const system = [
      '你是情报编辑。任务是把被截断或污染的进展 title（必要时 summary）重写成合格成稿。',
      `输出必须使用${lang}（locale=${input.locale}）；专有名词可保留原文。`,
      developmentTitleLengthRule(input.locale),
      '禁止把条目标题整段粘贴进进展标题。禁止在 title 里写 structuredFact、whyItMatters、mergeMode 等字段名。',
      '禁止用…/省略号收尾凑字数。',
      input.rewriteSummary
        ? 'summary 也一并重写：2～5 句可核验事实，完整收尾；可参考 evidence。'
        : 'summary 若已完整，可只做轻微润色，不要无故加长；若输入 summary 已完整请尽量保留事实。',
      '只输出 JSON，字段仅为 title、summary。',
      '不要编造证据里没有的事实。',
    ].join(' ');

    const userPayload = {
      locale: input.locale,
      current: {
        title: input.title.slice(0, 500),
        summary: input.summary.slice(0, 2000),
      },
      ...(input.evidenceText ? { evidence: input.evidenceText } : {}),
      rewriteSummary: input.rewriteSummary,
    };

    const result = await this.llm.completeJsonForTask<RewriteJson>(
      'feedItemTranslation',
      system,
      JSON.stringify(userPayload),
      {
        invocationContext: 'internal',
        monitorId: input.monitorId || undefined,
        userId: input.userId || undefined,
      },
    );

    const title = String(result.data?.title ?? '').trim();
    const summary = String(result.data?.summary ?? '').trim() || input.summary;
    if (!title) {
      throw new Error('rewrite_empty_title');
    }
    return { title, summary };
  }
}

function titleHardCap(locale: SupportedLocale): number {
  switch (locale) {
    case 'zh-CN':
    case 'ja':
      return 80;
    case 'ko':
      return 100;
    case 'en':
    default:
      return 140;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
