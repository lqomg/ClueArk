import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { LoggerService } from '../logger';
import {
  MonitorDevelopment,
  MonitorDevelopmentDocument,
} from '../intel-agent/developments/schemas/monitor-development.schema';
import { FeedItem, FeedItemDocument } from './schemas/feed-item.schema';
import { EvidenceImageService } from './evidence-image.service';
import { isDisplayableEvidenceImageUrl } from './evidence-image-key.util';

export type EvidenceImageRehostBackfillOptions = {
  dryRun?: boolean;
  /** Max candidates to process (0 = unlimited). */
  limit?: number;
  delayMs?: number;
};

export type EvidenceImageRehostBackfillResult = {
  developmentEvidenceIds: number;
  candidates: number;
  skippedNoise: number;
  attempted: number;
  rehosted: number;
  alreadyHadKey: number;
  failed: number;
};

@Injectable()
export class EvidenceImageRehostBackfillService {
  private readonly logger: ReturnType<LoggerService['createLogger']>;

  constructor(
    @InjectModel(MonitorDevelopment.name)
    private readonly developmentModel: Model<MonitorDevelopmentDocument>,
    @InjectModel(FeedItem.name) private readonly feedItemModel: Model<FeedItemDocument>,
    private readonly evidenceImage: EvidenceImageService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(EvidenceImageRehostBackfillService.name);
  }

  async run(opts: EvidenceImageRehostBackfillOptions = {}): Promise<EvidenceImageRehostBackfillResult> {
    const dryRun = Boolean(opts.dryRun);
    const limit = Math.max(0, opts.limit ?? 0);
    const delayMs = Math.max(0, opts.delayMs ?? 250);

    const idRows = await this.developmentModel
      .aggregate<{ _id: Types.ObjectId }>([
        {
          $project: {
            ids: {
              $setUnion: [
                {
                  $cond: [
                    { $ne: ['$primaryEvidenceItemId', null] },
                    ['$primaryEvidenceItemId'],
                    [],
                  ],
                },
                { $ifNull: ['$evidenceItemIds', []] },
              ],
            },
          },
        },
        { $unwind: '$ids' },
        { $match: { ids: { $type: 'objectId' } } },
        { $group: { _id: '$ids' } },
      ])
      .exec();

    const evidenceIds = idRows.map((r) => r._id).filter((id) => id instanceof Types.ObjectId);
    const result: EvidenceImageRehostBackfillResult = {
      developmentEvidenceIds: evidenceIds.length,
      candidates: 0,
      skippedNoise: 0,
      attempted: 0,
      rehosted: 0,
      alreadyHadKey: 0,
      failed: 0,
    };
    if (!evidenceIds.length) return result;

    const candidates = await this.feedItemModel
      .find({
        _id: { $in: evidenceIds },
        imageUrl: { $exists: true, $type: 'string', $ne: '' },
        $or: [{ imageKey: { $exists: false } }, { imageKey: null }, { imageKey: '' }],
      })
      .select({ _id: 1, imageUrl: 1, imageKey: 1 })
      .lean()
      .exec();

    result.candidates = candidates.length;
    this.logger.log(
      `event=evidence_rehost_backfill_start evidenceIds=${evidenceIds.length} candidates=${candidates.length} dryRun=${dryRun}`,
    );

    let processed = 0;
    for (const row of candidates) {
      if (limit > 0 && processed >= limit) break;
      const id = String(row._id);
      const imageUrl = String(row.imageUrl ?? '').trim();
      if (!isDisplayableEvidenceImageUrl(imageUrl)) {
        result.skippedNoise += 1;
        continue;
      }
      processed += 1;
      result.attempted += 1;

      if (dryRun) {
        this.logger.log(`event=evidence_rehost_backfill_dry feedItemId=${id}`);
        continue;
      }

      try {
        const out = await this.evidenceImage.extractForFeedItem(id);
        if (out.rehosted) result.rehosted += 1;
        else if (out.imageKey) result.alreadyHadKey += 1;
        else result.failed += 1;
      } catch (e) {
        result.failed += 1;
        const msg = e instanceof Error ? e.message : String(e);
        this.logger.warn(`event=evidence_rehost_backfill_fail feedItemId=${id} err=${msg.slice(0, 160)}`);
      }

      if (delayMs > 0) await sleep(delayMs);
    }

    this.logger.log(`event=evidence_rehost_backfill_done ${JSON.stringify(result)}`);
    return result;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
