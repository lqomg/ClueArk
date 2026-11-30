import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { FeedItem, FeedItemDocument } from '../feed-items/schemas/feed-item.schema';
import { Monitor, MonitorDocument } from '../monitors/schemas/monitor.schema';
import { Source, SourceDocument } from '../sources/schemas/source.schema';
import { FeedSimEmbeddingService } from '../feed-items/feed-sim-embedding.service';
import { FeedIncrementalClusterService } from '../feed-items/feed-incremental-cluster.service';
import { VectorStoreService } from '../vector-store/vector-store.service';
import type { FeedItemPayload, MonitorPayload } from '../vector-store/vector-store.types';
import { JobSchedulerService } from '../job-center/job-scheduler.service';
import { SystemSettingsService } from '../system-settings/system-settings.service';
import { LoggerService } from '../logger';
import { normalizeMinCosine } from '../monitors/monitor-match.util';
import { buildMonitorMatchText } from '../monitors/monitor-match-text.util';
import { normalizeSemanticFacets } from '../monitors/monitor-semantic.util';
import { MonitorTuningService } from '../monitor-tuning/monitor-tuning.service';
import type { ItemReadyPayload } from '../intel-agent/item-ready.types';
import { isMonitorDeleted } from '../monitors/monitor-deleted.util';
import { buildFeedItemEmbeddingText } from '../feed-items/feed-embedding-text.util';
import {
  EMBEDDING_TEXT_TYPE,
  MONITOR_RETRIEVAL_INSTRUCT,
} from '../feed-items/feed-embedding.types';

@Injectable()
export class MonitorPipelineService {
  private readonly logger: LoggerService;

  constructor(
    @InjectModel(FeedItem.name) private readonly feedItemModel: Model<FeedItemDocument>,
    @InjectModel(Monitor.name) private readonly monitorModel: Model<MonitorDocument>,
    @InjectModel(Source.name) private readonly sourceModel: Model<SourceDocument>,
    private readonly embeddings: FeedSimEmbeddingService,
    private readonly incrementalCluster: FeedIncrementalClusterService,
    private readonly vectorStore: VectorStoreService,
    private readonly scheduler: JobSchedulerService,
    private readonly systemSettings: SystemSettingsService,
    private readonly monitorTuning: MonitorTuningService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(MonitorPipelineService.name);
  }

  /**
   * Only re-run items that have not embedded successfully.
   * Excludes `embedded`: after embed, dedupe is cleared; re-enqueueing process_new_item would repeat embed/item_ready.
   * Monitor reindex historical matching uses intel rematchHistoricalItemsForMonitor, not this filter.
   */
  private needsEmbedItemFilter(cutoff: Date, sourceIds?: Types.ObjectId[]): Record<string, unknown> {
    const base: Record<string, unknown> = {
      publishedAt: { $gte: cutoff },
      $or: [
        { pipelineStatus: null },
        { pipelineStatus: { $exists: false } },
        { pipelineStatus: 'failed' },
      ],
    };
    if (sourceIds?.length) {
      base.sourceId = { $in: sourceIds };
    }
    return base;
  }

  private static readonly GLOBAL_CATCHUP_RECENT_HOURS = 720;
  private static readonly GLOBAL_CATCHUP_BATCH_LIMIT = 100;

  async enqueueUnembeddedCatchup(
    limit = MonitorPipelineService.GLOBAL_CATCHUP_BATCH_LIMIT,
  ): Promise<number> {
    const n = Math.min(Math.max(Math.floor(limit), 1), 500);
    const cutoff = new Date(
      Date.now() - MonitorPipelineService.GLOBAL_CATCHUP_RECENT_HOURS * 3600000,
    );
    const enabledSources = await this.sourceModel
      .find({
        enabled: true,
        $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }],
      })
      .select({ _id: 1 })
      .lean()
      .exec();
    const sourceIds = enabledSources.map((s) => s._id as Types.ObjectId);
    if (!sourceIds.length) return 0;

    const items = await this.feedItemModel
      .find(this.needsEmbedItemFilter(cutoff, sourceIds))
      .select({ _id: 1, sourceId: 1 })
      .sort({ publishedAt: -1 })
      .limit(n)
      .lean()
      .exec();

    for (const it of items) {
      await this.scheduler.enqueueProcessNewItem(String(it._id), String(it.sourceId), {
        trigger: 'cron',
      });
    }
    if (items.length) {
      this.logger.debug(`event=global_pipeline_catchup_enqueued count=${items.length}`);
    }
    return items.length;
  }

  /** Ingest layer: embed + cluster + Qdrant upsert, then emit item.ready */
  async embedItem(
    feedItemId: string,
    sourceId: string,
    opts?: { forceReembed?: boolean },
  ): Promise<ItemReadyPayload | null> {
    if (!this.embeddings.isEnabled() || !this.vectorStore.isEnabled()) {
      throw new Error('pipeline_unavailable: embedding 或 Qdrant 未就绪');
    }

    const item = await this.feedItemModel.findById(feedItemId).exec();
    if (!item) {
      this.logger.debug(`event=embed_skip feedItemId=${feedItemId} reason=item_not_found`);
      return null;
    }

    if (
      !opts?.forceReembed &&
      (item.pipelineStatus === 'embedded' || item.pipelineStatus === 'matched') &&
      item.clusterId != null
    ) {
      const existingVec = await this.vectorStore.getFeedItemVector(feedItemId);
      if (existingVec?.length) {
        const publishedAt = new Date(item.publishedAt);
        this.logger.debug(
          `event=embed_skip_already_embedded feedItemId=${feedItemId}`,
        );
        return {
          feedItemId,
          sourceId,
          clusterId: String(item.clusterId),
          publishedAt: publishedAt.toISOString(),
        };
      }
    }

    const title = String(item.title ?? '');
    const summary = String(item.summary ?? '');
    const social = item.social
      ? { authoredText: String(item.social.authoredText ?? '') }
      : null;
    const t0 = Date.now();
    const vectors = await this.embeddings.embedBatch(
      [buildFeedItemEmbeddingText({ title, summary, social })],
      { textType: EMBEDDING_TEXT_TYPE.Document },
    );
    const vec = vectors[0];
    if (!vec?.length) {
      await this.feedItemModel
        .updateOne({ _id: item._id }, { $set: { pipelineStatus: 'failed' } })
        .exec();
      this.logger.warn(
        `event=embed_failed feedItemId=${feedItemId} durationMs=${Date.now() - t0}`,
      );
      return null;
    }

    const publishedAt = new Date(item.publishedAt);
    const clusterResult = await this.incrementalCluster.resolveAndPersist(
      item._id as Types.ObjectId,
      publishedAt,
      vec,
    );
    const clusterIdStr = String(clusterResult.clusterId);

    const payload: FeedItemPayload = {
      feedItemId,
      sourceId,
      publishedAt: publishedAt.getTime(),
      title: title.slice(0, 200),
      link: String(item.link ?? ''),
      itemKey: String(item.itemKey ?? ''),
      embeddingKind: 'full',
      clusterId: clusterIdStr,
    };

    await this.vectorStore.upsertFeedItem(feedItemId, vec, payload);
    await this.feedItemModel
      .updateOne({ _id: item._id }, { $set: { pipelineStatus: 'embedded', embeddedAt: new Date() } })
      .exec();
    this.logger.debug(`event=embed_done feedItemId=${feedItemId} embedMs=${Date.now() - t0}`);

    return {
      feedItemId,
      sourceId,
      clusterId: clusterIdStr,
      publishedAt: publishedAt.toISOString(),
    };
  }

  async processNewItem(
    feedItemId: string,
    sourceId: string,
    parentJobId?: string,
    opts?: { notificationMode?: ItemReadyPayload['notificationMode'] },
  ): Promise<void> {
    this.logger.debug(`event=ingest_pipeline_start feedItemId=${feedItemId} sourceId=${sourceId}`);
    const ready = await this.embedItem(feedItemId, sourceId);
    if (!ready) return;
    const payload: ItemReadyPayload = opts?.notificationMode
      ? { ...ready, notificationMode: opts.notificationMode }
      : ready;
    await this.scheduler.enqueueItemReady(payload, {
      trigger: 'pipeline',
      parentJobId,
    });
    this.logger.debug(
      `event=ingest_pipeline_done feedItemId=${feedItemId} clusterId=${ready.clusterId}`,
    );
  }

  /**
   * Ops: re-embed items as title+summary without publishing item.ready
   * (no developments / notifications from vector refresh alone).
   */
  async reindexFeedEmbeddingsBatch(payload: {
    publishedAfter?: string;
    publishedBefore?: string;
    batchLimit?: number;
    afterId?: string;
  }): Promise<{
    processed: number;
    failed: number;
    nextAfterId: string | null;
    hasMore: boolean;
  }> {
    const batchLimit = Math.min(500, Math.max(1, Math.floor(payload.batchLimit ?? 200)));
    const afterMs = payload.publishedAfter
      ? new Date(payload.publishedAfter).getTime()
      : Date.now() - 30 * 24 * 3600000;
    const publishedAfter = new Date(Number.isFinite(afterMs) ? afterMs : Date.now() - 30 * 24 * 3600000);
    const filter: Record<string, unknown> = {
      publishedAt: { $gte: publishedAfter },
      pipelineStatus: { $in: ['embedded', 'matched', 'failed'] },
    };
    if (payload.publishedBefore) {
      const before = new Date(payload.publishedBefore);
      if (Number.isFinite(before.getTime())) {
        (filter.publishedAt as Record<string, unknown>).$lte = before;
      }
    }
    if (payload.afterId && Types.ObjectId.isValid(payload.afterId)) {
      filter._id = { $gt: new Types.ObjectId(payload.afterId) };
    }

    const items = await this.feedItemModel
      .find(filter)
      .select({ _id: 1, sourceId: 1 })
      .sort({ _id: 1 })
      .limit(batchLimit)
      .lean()
      .exec();

    let processed = 0;
    let failed = 0;
    for (const it of items) {
      const feedItemId = String(it._id);
      const sourceId = String(it.sourceId ?? '');
      try {
        const ready = await this.embedItem(feedItemId, sourceId, { forceReembed: true });
        if (ready) processed += 1;
        else failed += 1;
      } catch (err) {
        failed += 1;
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`event=reindex_feed_emb_item_failed feedItemId=${feedItemId} err=${msg}`);
      }
    }

    const last = items[items.length - 1];
    const nextAfterId = last ? String(last._id) : null;
    const hasMore = items.length >= batchLimit;
    this.logger.debug(
      `event=reindex_feed_emb_batch processed=${processed} failed=${failed} hasMore=${hasMore} nextAfterId=${nextAfterId ?? ''}`,
    );
    return { processed, failed, nextAfterId, hasMore };
  }

  async reindexMonitor(monitorId: string, backfill: boolean): Promise<void> {
    this.logger.debug(`event=reindex_start monitorId=${monitorId} backfill=${backfill}`);

    const monitor = await this.monitorModel.findById(monitorId).exec();
    if (isMonitorDeleted(monitor)) {
      this.logger.debug(`event=reindex_skip monitorId=${monitorId} reason=not_found_or_deleted`);
      return;
    }

    const tuning = await this.monitorTuning.getEffectiveForMonitor(monitorId);
    const monitorForMatch =
      typeof (monitor as unknown as { toObject?: () => Record<string, unknown> })?.toObject === 'function'
        ? (monitor as unknown as { toObject: () => Record<string, unknown> }).toObject()
        : (monitor as unknown as Record<string, unknown>);
    const emb = await this.embeddings.embedBatch(
      [buildMonitorMatchText({ ...monitorForMatch, tuning: tuning.vectorTuning })],
      {
        textType: EMBEDDING_TEXT_TYPE.Query,
        instruct: MONITOR_RETRIEVAL_INSTRUCT,
      },
    );
    const vec = emb[0];
    if (!vec?.length) {
      this.logger.warn(`event=reindex_skip monitorId=${monitorId} reason=embed_failed`);
      return;
    }
    await this.upsertMonitorPoint(monitor!, vec);

    let catchUpEnqueued = 0;
    if (backfill) {
      const hours = this.systemSettings.getCached().monitor.backfillHours;
      const cutoff = new Date(Date.now() - hours * 3600000);
      const sourceIds = (monitor!.sourceIds ?? []).map((x) => new Types.ObjectId(String(x)));
      if (sourceIds.length > 0) {
        const items = await this.feedItemModel
          .find(this.needsEmbedItemFilter(cutoff, sourceIds))
          .select({ _id: 1, sourceId: 1 })
          .lean()
          .exec();
        for (let i = 0; i < items.length; i++) {
          if (i > 0 && i % 50 === 0) {
            const still = await this.monitorModel
              .findById(monitorId)
              .select({ deletedAt: 1 })
              .lean()
              .exec();
            if (isMonitorDeleted(still)) {
              this.logger.debug(
                `event=reindex_abort monitorId=${monitorId} reason=deleted_during_backfill enqueued=${catchUpEnqueued}`,
              );
              return;
            }
          }
          const it = items[i]!;
          // Monitor reindex catch-up is historical; downstream item.ready must set historical_backfill,
          // else create→ready race pushes stale items as realtime.
          await this.scheduler.enqueueProcessNewItem(String(it._id), String(it.sourceId), {
            trigger: 'pipeline',
            notificationMode: 'historical_backfill',
          });
          catchUpEnqueued += 1;
        }
        this.logger.debug(
          `event=reindex_catchup_enqueued monitorId=${monitorId} catchUpItems=${catchUpEnqueued} backfillHours=${hours}`,
        );
      }
    }

    this.logger.debug(
      `event=reindex_done monitorId=${monitorId} backfill=${backfill} catchUpEnqueued=${catchUpEnqueued}`,
    );
  }

  async upsertMonitorPoint(monitor: MonitorDocument, vector: number[]): Promise<void> {
    const id = String(monitor._id);
    const payload: MonitorPayload = {
      monitorId: id,
      userId: String(monitor.userId),
      sourceIds: (monitor.sourceIds ?? []).map((x) => String(x)),
      minCosine: normalizeMinCosine(monitor.minCosine),
      deletedAt: monitor.deletedAt ? monitor.deletedAt.toISOString() : null,
    };
    await this.vectorStore.upsertMonitor(id, vector, payload);
    const facets = normalizeSemanticFacets(monitor.semanticFacets);
    if (facets.length) {
      const facetVectors = await this.embeddings.embedBatch(
        facets.map((facet) => facet.text),
        {
          textType: EMBEDDING_TEXT_TYPE.Query,
          instruct: MONITOR_RETRIEVAL_INSTRUCT,
        },
      );
      await this.vectorStore.replaceMonitorFacets(
        id,
        String(monitor.userId),
        facets,
        facetVectors,
        normalizeMinCosine(monitor.minCosine),
      );
    } else {
      await this.vectorStore.deleteMonitorFacets(id);
    }
    this.logger.debug(`event=monitor_vector_upserted monitorId=${id}`);
  }
}
