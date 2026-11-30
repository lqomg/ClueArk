import { JobSchedulerService } from './job-scheduler.service';
import { Injectable, Optional } from '@nestjs/common';
import { SystemSettingsService } from '../system-settings/system-settings.service';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { FeedIngestService } from '../feed-items/feed-ingest.service';
import { MonitorPipelineService } from '../monitor-pipeline/monitor-pipeline.service';
import { IntelAgentService } from '../intel-agent/intel-agent.service';
import { CreationBaselineService } from '../intel-agent/alert/creation-baseline.service';
import { Source, SourceDocument } from '../sources/schemas/source.schema';
import { pollIntervalBounds, resolveEffectivePollIntervalSec } from '../sources/source-poll-interval.util';
import { PushNotificationService } from '../intel-agent/notifications/push-notification.service';
import { EmailAlertNotificationService } from '../intel-agent/notifications/email-alert-notification.service';
import { DevelopmentsLocalizeJobService } from '../intel-agent/developments/developments-localize-job.service';
import { EvidenceImageService } from '../feed-items/evidence-image.service';
import { MonitorCoverageRepairService } from '../monitors/monitor-coverage-repair.service';
import { SocialFetchService } from '../twidata/social-fetch.service';
import type {
  CrawlSocialPayload,
  ItemReadyPayload,
  ProcessNewItemPayload,
  ReindexMonitorPayload,
  ReindexFeedEmbeddingsPayload,
  SendPushPayload,
  SendEmailPayload,
  LocalizeDevelopmentsPayload,
  ExtractEvidenceImagePayload,
  MonitorCoverageRepairPayload,
  SourcePollPayload,
} from './job.types';

@Injectable()
export class JobHandlerService {
  constructor(
    @InjectModel(Source.name) private readonly sourceModel: Model<SourceDocument>,
    private readonly ingest: FeedIngestService,
    private readonly pipeline: MonitorPipelineService,
    private readonly intelAgent: IntelAgentService,
    private readonly pushNotifications: PushNotificationService,
    private readonly emailAlerts: EmailAlertNotificationService,
    private readonly localizeJob: DevelopmentsLocalizeJobService,
    private readonly scheduler: JobSchedulerService,
    private readonly systemSettings: SystemSettingsService,
    private readonly evidenceImage: EvidenceImageService,
    private readonly coverageRepair: MonitorCoverageRepairService,
    private readonly socialFetch: SocialFetchService,
    @Optional() private readonly creationBaseline?: CreationBaselineService,
  ) {}

  private pollBounds() {
    const sp = this.systemSettings.getCached().sourcePoll;
    return pollIntervalBounds({
      defaultSec: sp.defaultSec,
      unmonitoredDefaultSec: sp.unmonitoredDefaultSec,
    });
  }

  private async touchSourcePollSchedule(sourceId: string): Promise<void> {
    const src = await this.sourceModel
      .findById(sourceId)
      .select({ pollIntervalSec: 1, monitoredByCount: 1 })
      .exec();
    if (!src) return;
    const now = new Date();
    const intervalSec = resolveEffectivePollIntervalSec({
      pollIntervalSec: src.pollIntervalSec,
      monitoredByCount: src.monitoredByCount,
      bounds: this.pollBounds(),
    });
    const next = new Date(Date.now() + intervalSec * 1000);
    await this.sourceModel
      .updateOne({ _id: src._id }, { $set: { lastPolledAt: now, nextPollAt: next } })
      .exec();
  }

  async handleSourcePoll(payload: SourcePollPayload): Promise<Record<string, unknown>> {
    const { sourceId, kind } = payload;
    let upserted = 0;
    try {
      if (kind === 'rss' && payload.feedUrl) {
        upserted = await this.ingest.ingestOneSource(
          new Types.ObjectId(sourceId),
          payload.feedUrl,
        );
      } else if (kind === 'web' && payload.web?.url) {
        upserted = await this.ingest.ingestOneWebSource(
          new Types.ObjectId(sourceId),
          payload.web,
        );
      }
      return { upserted, kind, sourceId };
    } finally {
      await this.touchSourcePollSchedule(sourceId);
    }
  }

  async handleProcessNewItem(
    payload: ProcessNewItemPayload,
    mongoJobId: string,
  ): Promise<Record<string, unknown>> {
    await this.pipeline.processNewItem(payload.feedItemId, payload.sourceId, mongoJobId, {
      notificationMode: payload.notificationMode,
    });
    return { feedItemId: payload.feedItemId, sourceId: payload.sourceId };
  }

  async handleItemReady(
    payload: ItemReadyPayload,
    mongoJobId: string,
  ): Promise<Record<string, unknown>> {
    await this.intelAgent.processItemReady(payload, mongoJobId);
    return {
      feedItemId: payload.feedItemId,
      sourceId: payload.sourceId,
      clusterId: payload.clusterId,
    };
  }

  async handleReindexMonitor(
    payload: ReindexMonitorPayload,
    _mongoJobId?: string,
  ): Promise<Record<string, unknown>> {
    if (payload.settleCatchup && this.creationBaseline) {
      const settled = await this.creationBaseline.settleCatchup(payload.monitorId);
      return {
        monitorId: payload.monitorId,
        settleCatchup: true,
        ...settled,
      };
    }
    const backfill = payload.backfill !== false;
    await this.pipeline.reindexMonitor(payload.monitorId, backfill);
    let rematch: { rematchCandidates: number; rematchEnqueued: number } | undefined;
    if (backfill) {
      // Historical backfill wrote cards: only embedding before; intel rematch promised in comment never wired
      rematch = await this.intelAgent.rematchHistoricalItemsForMonitor(
        payload.monitorId,
        _mongoJobId,
      );
    }
    return {
      monitorId: payload.monitorId,
      backfill,
      ...(rematch ?? {}),
    };
  }

  async handleReindexFeedEmbeddings(
    payload: ReindexFeedEmbeddingsPayload,
    mongoJobId?: string,
  ): Promise<Record<string, unknown>> {
    const batch = await this.pipeline.reindexFeedEmbeddingsBatch(payload);
    if (batch.hasMore && batch.nextAfterId) {
      await this.scheduler.enqueueReindexFeedEmbeddings(
        {
          publishedAfter: payload.publishedAfter,
          publishedBefore: payload.publishedBefore,
          batchLimit: payload.batchLimit,
          afterId: batch.nextAfterId,
        },
        { trigger: 'pipeline', parentJobId: mongoJobId },
      );
    }
    return { ...batch };
  }

  async handleLocalizeDevelopments(
    payload: LocalizeDevelopmentsPayload,
  ): Promise<Record<string, unknown>> {
    return this.localizeJob.runFromJob(payload);
  }

  async handleExtractEvidenceImage(
    payload: ExtractEvidenceImagePayload,
  ): Promise<Record<string, unknown>> {
    return this.evidenceImage.extractForFeedItem(payload.feedItemId);
  }

  async handleMonitorCoverageRepair(
    payload: MonitorCoverageRepairPayload,
  ): Promise<Record<string, unknown>> {
    return this.coverageRepair.repair(payload.monitorId);
  }

  async handleSendPush(payload: SendPushPayload): Promise<Record<string, unknown>> {
    return this.pushNotifications.sendAlertPush(payload);
  }

  async handleSendEmail(payload: SendEmailPayload): Promise<Record<string, unknown>> {
    return this.emailAlerts.sendAlertEmail(payload);
  }

  async handleCrawlSocial(payload: CrawlSocialPayload): Promise<Record<string, unknown>> {
    return this.socialFetch.runCrawlSocial(payload);
  }
}
