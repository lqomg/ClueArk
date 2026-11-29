import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  MonitorDevelopment,
  MonitorDevelopmentDocument,
} from './schemas/monitor-development.schema';
import { UserPreferencesService } from '../../users/user-preferences.service';
import { FeedItemTranslationService } from '../../feed-items/feed-item-translation.service';
import {
  normalizeLocale,
  textLooksLikeLocale,
  type SupportedLocale,
} from '../../../common/utils/locale.utils';
import { LoggerService } from '../../logger';

export type DevelopmentsLocaleBackfillOptions = {
  dryRun?: boolean;
  limit?: number;
  delayMs?: number;
};

export type DevelopmentsLocaleBackfillResult = {
  scanned: number;
  needed: number;
  updated: number;
  skipped: number;
  failed: number;
};

@Injectable()
export class DevelopmentsLocaleBackfillService {
  private readonly logger: LoggerService;

  constructor(
    @InjectModel(MonitorDevelopment.name)
    private readonly developmentModel: Model<MonitorDevelopmentDocument>,
    private readonly userPreferences: UserPreferencesService,
    private readonly translations: FeedItemTranslationService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(DevelopmentsLocaleBackfillService.name);
  }

  async run(opts: DevelopmentsLocaleBackfillOptions = {}): Promise<DevelopmentsLocaleBackfillResult> {
    const dryRun = Boolean(opts.dryRun);
    const limit = Math.max(0, opts.limit ?? 0);
    const delayMs = Math.max(0, opts.delayMs ?? 300);
    const cursor = this.developmentModel
      .find({})
      .sort({ createdAt: 1 })
      .select({ title: 1, summary: 1, locale: 1, userId: 1, monitorId: 1 })
      .lean()
      .cursor();

    const result: DevelopmentsLocaleBackfillResult = {
      scanned: 0,
      needed: 0,
      updated: 0,
      skipped: 0,
      failed: 0,
    };

    for await (const row of cursor) {
      if (limit > 0 && result.needed >= limit) break;
      result.scanned += 1;
      const id = String(row._id);
      const userId = String(row.userId ?? '');
      const monitorId = String(row.monitorId ?? '');
      const title = String(row.title ?? '').trim();
      const summary = String(row.summary ?? '').trim();
      if (!userId || !Types.ObjectId.isValid(userId) || (!title && !summary)) {
        result.skipped += 1;
        continue;
      }

      let locale: SupportedLocale;
      try {
        locale = await this.userPreferences.getLocaleOrDefault(userId);
      } catch {
        result.failed += 1;
        continue;
      }

      const storedLocale = normalizeLocale(String(row.locale ?? ''));
      const sample = `${title}\n${summary}`.trim();
      const localeMismatch = storedLocale !== locale;
      const languageMismatch = !textLooksLikeLocale(sample, locale);
      if (!localeMismatch && !languageMismatch) {
        result.skipped += 1;
        continue;
      }

      result.needed += 1;
      if (dryRun) {
        this.logger.log(
          `event=dev_locale_backfill_dry id=${id} stored=${storedLocale} target=${locale}`,
        );
        continue;
      }

      try {
        let nextTitle = title;
        let nextSummary = summary;
        if (title && !textLooksLikeLocale(title, locale)) {
          nextTitle = (
            await this.translations.translatePlainText(title, locale, {
              invocationContext: 'internal',
              userId,
              monitorId,
            })
          ).text;
        }
        if (summary && !textLooksLikeLocale(summary, locale)) {
          nextSummary = (
            await this.translations.translatePlainText(summary, locale, {
              invocationContext: 'internal',
              userId,
              monitorId,
            })
          ).text;
        }
        await this.developmentModel
          .updateOne(
            { _id: row._id },
            {
              $set: {
                title: nextTitle.slice(0, 300),
                summary: nextSummary.slice(0, 4000),
                locale,
              },
            },
          )
          .exec();
        result.updated += 1;
        this.logger.log(`event=dev_locale_backfill_ok id=${id} locale=${locale}`);
        if (delayMs > 0) await sleep(delayMs);
      } catch (e) {
        result.failed += 1;
        const msg = e instanceof Error ? e.message : String(e);
        this.logger.warn(`event=dev_locale_backfill_fail id=${id} err=${msg}`);
      }
    }

    this.logger.log(
      `event=dev_locale_backfill_done scanned=${result.scanned} needed=${result.needed} updated=${result.updated} skipped=${result.skipped} failed=${result.failed} dryRun=${dryRun}`,
    );
    return result;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
