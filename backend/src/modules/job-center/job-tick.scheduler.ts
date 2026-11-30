import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { SystemSettingsService } from '../system-settings/system-settings.service';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { MonitorPipelineService } from '../monitor-pipeline/monitor-pipeline.service';
import { Source, SourceDocument } from '../sources/schemas/source.schema';
import { SOURCE_KIND } from '../sources/source-kind';
import { pollIntervalBounds, resolveEffectivePollIntervalSec, shouldDeferUnmonitoredPoll } from '../sources/source-poll-interval.util';
import { SOCIAL_PLATFORM, SOCIAL_PLATFORMS } from '../sources/social-platform';
import { TwidataClient } from '../twidata/twidata.client';
import { LoggerService } from '../logger';
import {
  buildWorkerCronSpecs,
  CRON_COVERAGE_HEALTH,
  CRON_CRAWL_SOCIAL,
  CRON_FEED_RECONCILE,
  CRON_SOURCE_POLL,
} from './worker-config.util';
import { CRON_JOB_HISTORY_CLEANUP, CRON_PUSH_DELIVERY_REQUEUE } from './job.constants';
import { JobLifecycleService } from './job-lifecycle.service';
import { JobSchedulerService } from './job-scheduler.service';
import { NotificationsService } from '../intel-agent/notifications/notifications.service';
import { CoverageHealthService } from '../monitors/coverage-health.service';

@Injectable()
export class JobTickScheduler implements OnApplicationBootstrap {
  private readonly logger: LoggerService;
  private sourceTicking = false;
  private crawlSocialTicking = false;
  private pushRequeueTicking = false;
  private historyCleanupTicking = false;
  private reconcileTicking = false;
  private coverageHealthTicking = false;
  private registeredExpressions = new Map<string, string>();

  constructor(
    @InjectModel(Source.name) private readonly sourceModel: Model<SourceDocument>,
    private readonly scheduler: JobSchedulerService,
    private readonly lifecycle: JobLifecycleService,
    private readonly pipeline: MonitorPipelineService,
    private readonly twidata: TwidataClient,
    private readonly systemSettings: SystemSettingsService,
    private readonly schedulerRegistry: SchedulerRegistry,
    loggerService: LoggerService,
    private readonly notifications: NotificationsService,
    private readonly coverageHealth: CoverageHealthService,
  ) {
    this.logger = loggerService.createLogger(JobTickScheduler.name);
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.systemSettings.get();
    this.reloadCronJobs();
    this.registerCronJob(CRON_PUSH_DELIVERY_REQUEUE, '*/2 * * * *', () =>
      this.runPushDeliveryRequeueCron(),
    );
    // Daily 08:00 purge expired job audit rows
    this.registerCronJob(CRON_JOB_HISTORY_CLEANUP, '0 8 * * *', () => this.runJobHistoryCleanupCron());
    void this.pushDeliveryRequeueTick('startup');
    void this.sourcePollTick('startup');
    void this.crawlSocialTick('startup');
  }

  reloadCronJobs(): void {
    const settings = this.systemSettings.getCached();
    const specs = buildWorkerCronSpecs(settings);
    for (const { name, expression, run } of specs.map((s) => ({
      ...s,
      run: this.handlerForCron(s.name),
    }))) {
      const prev = this.registeredExpressions.get(name);
      if (prev === expression && this.schedulerRegistry.doesExist('cron', name)) {
        continue;
      }
      this.registerCronJob(name, expression, run);
      this.registeredExpressions.set(name, expression);
      if (prev && prev !== expression) {
        this.logger.log(`event=cron_reloaded name=${name} old="${prev}" new="${expression}"`);
      }
    }
  }

  private handlerForCron(name: string): () => void | Promise<void> {
    switch (name) {
      case CRON_SOURCE_POLL:
        return () => this.runSourcePollCron();
      case CRON_CRAWL_SOCIAL:
        return () => this.runCrawlSocialCron();
      case CRON_FEED_RECONCILE:
        return () => this.runFeedReconcileCron();
      case CRON_COVERAGE_HEALTH:
        return () => this.runCoverageHealthCron();
      default:
        return () => undefined;
    }
  }

  private registerCronJob(
    name: string,
    expression: string,
    handler: () => void | Promise<void>,
  ): void {
    if (this.schedulerRegistry.doesExist('cron', name)) {
      this.schedulerRegistry.deleteCronJob(name);
    }
    const job = new CronJob(expression, () => {
      void handler();
    });
    this.schedulerRegistry.addCronJob(name, job);
    job.start();
    this.logger.log(`event=cron_registered name=${name} expression="${expression}"`);
  }

  async runSourcePollCron(): Promise<void> {
    await this.sourcePollTick('cron');
  }

  async runCrawlSocialCron(): Promise<void> {
    await this.crawlSocialTick('cron');
  }

  async runPushDeliveryRequeueCron(): Promise<void> {
    await this.pushDeliveryRequeueTick('cron');
  }

  async runJobHistoryCleanupCron(): Promise<void> {
    if (this.historyCleanupTicking) return;
    this.historyCleanupTicking = true;
    try {
      await this.lifecycle.cleanupExpiredJobs();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.warn(`event=job_history_cleanup_failed err=${msg}`);
    } finally {
      this.historyCleanupTicking = false;
    }
  }

  private async pushDeliveryRequeueTick(trigger: 'startup' | 'cron'): Promise<void> {
    if (this.pushRequeueTicking) return;
    this.pushRequeueTicking = true;
    try {
      const requeued = await this.notifications.requeueRecoverablePushDeliveries(100);
      if (requeued > 0) {
        this.logger.log(`event=notification_delivery_requeue trigger=${trigger} requeued=${requeued}`);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.warn(`event=notification_delivery_requeue_failed trigger=${trigger} err=${msg}`);
    } finally {
      this.pushRequeueTicking = false;
    }
  }

  async runFeedReconcileCron(): Promise<void> {
    if (this.reconcileTicking) return;
    this.reconcileTicking = true;
    try {
      const pipelineEnqueued = await this.pipeline.enqueueUnembeddedCatchup();
      if (pipelineEnqueued > 0) {
        this.logger.log(`event=feed_reconcile_tick pipelineEnqueued=${pipelineEnqueued}`);
      }
    } finally {
      this.reconcileTicking = false;
    }
  }

  async runCoverageHealthCron(): Promise<void> {
    if (this.coverageHealthTicking) return;
    this.coverageHealthTicking = true;
    try {
      await this.coverageHealth.runCoverageHealthTick();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.warn(`event=coverage_health_tick_failed err=${msg}`);
    } finally {
      this.coverageHealthTicking = false;
    }
  }

  private async sourcePollTick(trigger: string): Promise<void> {
    if (this.sourceTicking) return;
    this.sourceTicking = true;
    const now = new Date();
    try {
      const pollBounds = this.sourcePollBounds();
      const due = await this.sourceModel
        .find({
          enabled: true,
          kind: { $in: [SOURCE_KIND.RSS, SOURCE_KIND.WEB] },
          $and: [
            { $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }] },
            { $or: [{ nextPollAt: null }, { nextPollAt: { $lte: now } }] },
          ],
        })
        .sort({ nextPollAt: 1, _id: 1 })
        .limit(20)
        .exec();

      let enqueued = 0;
      let deferred = 0;
      for (const src of due) {
        const deferredUntil = shouldDeferUnmonitoredPoll({
          now,
          lastPolledAt: src.lastPolledAt,
          nextPollAt: src.nextPollAt,
          pollIntervalSec: src.pollIntervalSec,
          monitoredByCount: src.monitoredByCount,
          bounds: pollBounds,
        });
        if (deferredUntil) {
          await this.sourceModel
            .updateOne({ _id: src._id }, { $set: { nextPollAt: deferredUntil } })
            .exec();
          deferred += 1;
          continue;
        }
        const sourceId = String(src._id);
        let enq: { skipped?: boolean } | null = null;
        if (src.kind === SOURCE_KIND.RSS && src.rss?.feedUrl) {
          enq = await this.scheduler.enqueue({
            type: 'source_poll',
            payload: { sourceId, kind: 'rss', feedUrl: src.rss.feedUrl },
            trigger: trigger === 'startup' ? 'startup' : 'cron',
          });
        } else if (src.kind === SOURCE_KIND.WEB && src.web?.url) {
          enq = await this.scheduler.enqueue({
            type: 'source_poll',
            payload: { sourceId, kind: 'web', web: src.web },
            trigger: trigger === 'startup' ? 'startup' : 'cron',
          });
        } else {
          await this.bumpSocialNextPollAt(src._id, src.pollIntervalSec, src.monitoredByCount);
          continue;
        }
        if (enq.skipped) {
          await this.bumpSocialNextPollAt(src._id, src.pollIntervalSec, src.monitoredByCount);
        } else {
          enqueued += 1;
        }
      }
      if (enqueued || deferred) {
        this.logger.log(
          `event=source_poll_tick trigger=${trigger} enqueued=${enqueued} deferred=${deferred}`,
        );
      }
    } finally {
      this.sourceTicking = false;
    }
  }

  private async crawlSocialTick(trigger: string): Promise<void> {
    if (this.crawlSocialTicking) return;
    this.crawlSocialTicking = true;
    try {
      if (!this.twidata.isConfigured()) {
        this.logger.warn('event=crawl_social_skip reason=twidata_api_key_missing');
        return;
      }

      const now = new Date();
      const pollBounds = this.sourcePollBounds();
      const rows = await this.listDueSocial(now, 20);

      let enqueued = 0;
      let deferred = 0;
      for (const row of rows) {
        const deferredUntil = shouldDeferUnmonitoredPoll({
          now,
          lastPolledAt: row.lastPolledAt,
          nextPollAt: row.nextPollAt,
          pollIntervalSec: row.pollIntervalSec,
          monitoredByCount: row.monitoredByCount,
          bounds: pollBounds,
        });
        if (deferredUntil) {
          await this.sourceModel
            .updateOne({ _id: row._id }, { $set: { nextPollAt: deferredUntil } })
            .exec();
          deferred += 1;
          continue;
        }
        const social = row.social as {
          platform?: string;
          userId?: string;
          screenName?: string;
          lastSeenPostId?: string | null;
        } | undefined;
        const userId = social?.userId?.trim();
        if (!userId) {
          await this.bumpSocialNextPollAt(row._id, row.pollIntervalSec, row.monitoredByCount);
          continue;
        }

        const platform = (social?.platform?.trim().toLowerCase() || SOCIAL_PLATFORM.X) as
          | typeof SOCIAL_PLATFORM.X
          | typeof SOCIAL_PLATFORM.TRUTHSOCIAL;

        const enq = await this.scheduler.enqueue({
          type: 'crawl_social',
          payload: {
            sourceId: String(row._id),
            platform,
            userId,
            screenName: (social?.screenName ?? '').replace(/^@/, '').trim(),
            lastSeenPostId: social?.lastSeenPostId ?? null,
          },
          trigger: trigger === 'startup' ? 'startup' : 'cron',
        });
        if (enq.skipped) {
          await this.bumpSocialNextPollAt(row._id, row.pollIntervalSec, row.monitoredByCount);
        } else {
          enqueued += 1;
        }
      }
      if (enqueued || deferred) {
        this.logger.log(
          `event=crawl_social_tick trigger=${trigger} enqueued=${enqueued} deferred=${deferred}`,
        );
      }
    } finally {
      this.crawlSocialTicking = false;
    }
  }


  private dueSocialFilter(now: Date, monitored: boolean) {
    return {
      kind: SOURCE_KIND.SOCIAL,
      enabled: true,
      'social.platform': { $in: [...SOCIAL_PLATFORMS] },
      'social.userId': { $exists: true, $ne: '' },
      monitoredByCount: monitored ? { $gt: 0 } : { $in: [0, null] },
      $and: [
        { $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }] },
        { $or: [{ nextPollAt: null }, { nextPollAt: { $lte: now } }] },
      ],
    };
  }

  private async listDueSocial(now: Date, limit: number) {
    const select = { _id: 1, social: 1, pollIntervalSec: 1, monitoredByCount: 1, lastPolledAt: 1, nextPollAt: 1 };
    const monitored = await this.sourceModel
      .find(this.dueSocialFilter(now, true))
      .select(select)
      .sort({ nextPollAt: 1, _id: 1 })
      .limit(limit)
      .lean()
      .exec();
    if (monitored.length >= limit) return monitored;
    const rest = await this.sourceModel
      .find(this.dueSocialFilter(now, false))
      .select(select)
      .sort({ nextPollAt: 1, _id: 1 })
      .limit(limit - monitored.length)
      .lean()
      .exec();
    return [...monitored, ...rest];
  }

  private async bumpSocialNextPollAt(
    sourceId: unknown,
    pollIntervalSec?: number | null,
    monitoredByCount?: number | null,
  ): Promise<void> {
    const intervalSec = resolveEffectivePollIntervalSec({
      pollIntervalSec,
      monitoredByCount,
      bounds: this.sourcePollBounds(),
    });
    const next = new Date(Date.now() + intervalSec * 1000);
    await this.sourceModel.updateOne({ _id: sourceId }, { $set: { nextPollAt: next } }).exec();
  }

  private sourcePollBounds() {
    const sp = this.systemSettings.getCached().sourcePoll;
    return pollIntervalBounds({
      defaultSec: sp.defaultSec,
      unmonitoredDefaultSec: sp.unmonitoredDefaultSec,
    });
  }
}
