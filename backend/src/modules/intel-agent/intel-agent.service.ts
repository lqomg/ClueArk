import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { FeedItem, FeedItemDocument } from '../feed-items/schemas/feed-item.schema';
import { Monitor, MonitorDocument } from '../monitors/schemas/monitor.schema';
import { VectorStoreService } from '../vector-store/vector-store.service';
import { SystemSettingsService } from '../system-settings/system-settings.service';
import { LoggerService } from '../logger';
import type { ItemReadyPayload } from './item-ready.types';
import { isMonitorDeleted } from '../monitors/monitor-deleted.util';
import { resolveRefIdString } from '../../common/utils/mongoose.utils';
import { AlertEvaluateService } from './alert/alert-evaluate.service';
import {
  RetryableIntelError,
  isRetryableIntelError,
} from './alert/retryable-intel.error';

@Injectable()
export class IntelAgentService {
  private readonly logger: LoggerService;

  constructor(
    @InjectModel(FeedItem.name) private readonly feedItemModel: Model<FeedItemDocument>,
    @InjectModel(Monitor.name) private readonly monitorModel: Model<MonitorDocument>,
    private readonly vectorStore: VectorStoreService,
    private readonly systemSettings: SystemSettingsService,
    private readonly alertEvaluate: AlertEvaluateService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(IntelAgentService.name);
  }

  /** Consume item.ready → bound-source recall + admission+judge (sync). */
  async processItemReady(payload: ItemReadyPayload, parentJobId?: string): Promise<void> {
    const { feedItemId, sourceId, clusterId } = payload;
    this.logger.debug(`event=intel_item_ready feedItemId=${feedItemId} sourceId=${sourceId}`);

    if (!this.vectorStore.isEnabled()) {
      throw new Error('intel_unavailable: Qdrant 未就绪');
    }

    const item = await this.feedItemModel
      .findById(feedItemId)
      .populate({ path: 'sourceId', select: 'displayName' })
      .exec();
    if (!item) {
      this.logger.debug(`event=intel_skip feedItemId=${feedItemId} reason=item_not_found`);
      return;
    }

    const vec = await this.vectorStore.getFeedItemVector(feedItemId);
    if (!vec?.length) {
      this.logger.warn(`event=intel_vector_missing feedItemId=${feedItemId}`);
      throw new RetryableIntelError(
        `intel_vector_missing feedItemId=${feedItemId}`,
        'vector_missing',
      );
    }

    try {
      const result = await this.alertEvaluate.evaluateItem({
        feedItemId,
        sourceId,
        clusterId,
        // reindex catch-up passes historical_backfill explicitly; default realtime; evaluate resolves from ingest time
        notificationMode: payload.notificationMode ?? 'realtime',
        feedItem: item,
        itemVec: vec,
      });

      await this.feedItemModel
        .updateOne(
          { _id: item._id },
          {
            $set: {
              pipelineStatus: result.evaluatedMonitorCount > 0 ? 'matched' : 'embedded',
            },
          },
        )
        .exec();

      this.logger.debug(
        `event=intel_alert_eval feedItemId=${feedItemId} matched=${result.matched} alerts=${result.alertsCreated} dropped=${result.dropped} parentJobId=${parentJobId ?? ''}`,
      );
    } catch (matchErr) {
      if (isRetryableIntelError(matchErr)) {
        const completed = matchErr.extra.completedMonitorCount ?? 0;
        if (matchErr.kind === 'monitor_eval' && completed > 0) {
          await this.feedItemModel
            .updateOne({ _id: item._id }, { $set: { pipelineStatus: 'matched' } })
            .exec();
        }
        const msg = matchErr.message;
        this.logger.error(`event=intel_match_retry feedItemId=${feedItemId} err=${msg}`);
        throw matchErr;
      }
      await this.feedItemModel
        .updateOne({ _id: item._id }, { $set: { pipelineStatus: 'failed' } })
        .exec();
      const msg = matchErr instanceof Error ? matchErr.message : String(matchErr);
      this.logger.error(`event=intel_match_failed feedItemId=${feedItemId} err=${msg}`);
      throw matchErr;
    }

    this.logger.debug(`event=intel_done feedItemId=${feedItemId} clusterId=${clusterId}`);
  }

  /**
   * After reindex: rerun historical items on bound sources through admission+judge (historical_backfill, no push).
   */
  async rematchHistoricalItemsForMonitor(
    monitorId: string,
    parentJobId?: string,
    opts?: { publishedAfter?: string | Date | null },
  ): Promise<{ rematchCandidates: number; rematchEnqueued: number }> {
    const empty = { rematchCandidates: 0, rematchEnqueued: 0 };
    const monitor = await this.monitorModel
      .findById(monitorId)
      .select({ sourceIds: 1, createStatus: 1, deletedAt: 1 })
      .exec();
    if (isMonitorDeleted(monitor)) {
      this.logger.debug(`event=rematch_skip monitorId=${monitorId} reason=not_found_or_deleted`);
      return empty;
    }
    if (String(monitor!.createStatus ?? 'ready') !== 'ready') {
      this.logger.debug(
        `event=rematch_skip monitorId=${monitorId} reason=monitor_not_ready createStatus=${String(monitor!.createStatus ?? '')}`,
      );
      return empty;
    }

    const sourceIds = (monitor!.sourceIds ?? []).map((x) => String(x));
    if (!sourceIds.length) {
      this.logger.debug(`event=rematch_skip monitorId=${monitorId} reason=no_sources`);
      return empty;
    }

    const settings = this.systemSettings.getCached().monitor;
    const hours = settings.backfillHours;
    const cap = settings.timelineCandidateCap;
    let periodStartMs = Date.now() - hours * 3600000;
    const publishedAfterRaw = opts?.publishedAfter;
    if (publishedAfterRaw != null && publishedAfterRaw !== '') {
      const parsed =
        publishedAfterRaw instanceof Date
          ? publishedAfterRaw
          : new Date(String(publishedAfterRaw));
      if (!Number.isNaN(parsed.getTime())) {
        periodStartMs = parsed.getTime();
      }
    }
    const sourceObjectIds = sourceIds
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));

    // Primary sources first: evaluate primary_subject_feed, then other bound sources
    const primaryIdSet = new Set(
      ((monitor as { sourceBindings?: Array<{ sourceId?: unknown; role?: string }> }).sourceBindings ?? [])
        .filter((b) => String(b.role ?? '') === 'primary_subject_feed')
        .map((b) => String(b.sourceId ?? ''))
        .filter((id) => Types.ObjectId.isValid(id)),
    );
    const orderedSourceOids = [
      ...sourceObjectIds.filter((id) => primaryIdSet.has(String(id))),
      ...sourceObjectIds.filter((id) => !primaryIdSet.has(String(id))),
    ];

    // Even per-source quota so high-volume reference feeds do not crowd primary near-window items
    const perSource = Math.max(
      20,
      Math.min(120, Math.floor(cap / Math.max(orderedSourceOids.length, 1))),
    );
    const boundRows: Array<{ _id: unknown; sourceId?: unknown; clusterId?: unknown }> = [];
    for (const sourceOid of orderedSourceOids) {
      const rows = await this.feedItemModel
        .find({
          sourceId: sourceOid,
          publishedAt: { $gte: new Date(periodStartMs) },
          pipelineStatus: { $in: ['embedded', 'matched'] },
        })
        .select({ _id: 1, sourceId: 1, clusterId: 1 })
        .sort({ publishedAt: -1 })
        .limit(perSource)
        .lean()
        .exec();
      boundRows.push(...rows);
    }

    let rematchEnqueued = 0;
    for (const row of boundRows) {
      const feedItemId = String(row._id);
      const sourceId = resolveRefIdString(row.sourceId) ?? '';
      const clusterId = resolveRefIdString(row.clusterId) || feedItemId;
      if (!sourceId) continue;
      const result = await this.alertEvaluate.evaluateItem({
        feedItemId,
        sourceId,
        clusterId,
        notificationMode: 'historical_backfill',
        monitorIds: [monitorId],
      });
      if (result.alertsCreated > 0) {
        rematchEnqueued += 1;
      }
    }

    this.logger.debug(
      `event=rematch_done monitorId=${monitorId} candidates=${boundRows.length} evaluated=${rematchEnqueued} parentJobId=${parentJobId ?? ''}`,
    );
    return { rematchCandidates: boundRows.length, rematchEnqueued };
  }
}
