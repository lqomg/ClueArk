import { Inject, Injectable, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { randomUUID } from 'crypto';
import { FeedIngestService } from '../feed-items/feed-ingest.service';
import { Monitor, MonitorDocument } from '../monitors/schemas/monitor.schema';
import { JobSchedulerService } from '../job-center/job-scheduler.service';
import type { CrawlSocialPayload } from '../job-center/job.types';
import { defaultPickNewerPostId } from '../sources/adapters/social/social-platform.handler';
import { SOCIAL_UPSTREAM, type SocialUpstream } from '../sources/adapters/social/social-upstream';
import { parseSocialPlatform, SOCIAL_PLATFORM } from '../sources/social-platform';
import { Source, SourceDocument } from '../sources/schemas/source.schema';
import {
  pollIntervalBounds,
  resolveEffectivePollIntervalSec,
} from '../sources/source-poll-interval.util';
import { SystemSettingsService } from '../system-settings/system-settings.service';
import { buildSocialIngestBody, maxPostId } from './social-fetch.mapper';

const SOCIAL_FIRST_FETCH_MAX = 50;
const SOCIAL_INCREMENTAL_INGEST_MAX = 5;

@Injectable()
export class SocialFetchService {
  constructor(
    @Inject(SOCIAL_UPSTREAM) private readonly upstream: SocialUpstream,
    private readonly ingest: FeedIngestService,
    private readonly systemSettings: SystemSettingsService,
    @InjectModel(Source.name) private readonly sourceModel: Model<SourceDocument>,
    @Optional() @InjectModel(Monitor.name) private readonly monitorModel?: Model<MonitorDocument>,
    @Optional() private readonly scheduler?: JobSchedulerService,
  ) {}

  isConfigured(): boolean {
    return this.upstream.isConfigured();
  }

  async runCrawlSocial(payload: CrawlSocialPayload): Promise<Record<string, unknown>> {
    if (!this.isConfigured()) {
      throw new Error(`${this.upstream.id}_api_key_missing`);
    }

    const platform =
      parseSocialPlatform(payload.platform) ??
      (payload.platform === SOCIAL_PLATFORM.TRUTHSOCIAL
        ? SOCIAL_PLATFORM.TRUTHSOCIAL
        : SOCIAL_PLATFORM.X);

    if (!this.upstream.supportsPlatform(platform)) {
      throw new Error(
        `social_upstream_unsupported_platform platform=${platform} upstream=${this.upstream.id}`,
      );
    }

    const sourceId = payload.sourceId;
    const isFirst =
      !(await this.sourceModel
        .findById(sourceId)
        .select({ 'crawl.lastSuccessAt': 1 })
        .lean()
        .exec())?.crawl?.lastSuccessAt;

    const maxItems = Math.min(
      payload.maxItems ?? (isFirst ? SOCIAL_FIRST_FETCH_MAX : SOCIAL_INCREMENTAL_INGEST_MAX),
      isFirst ? SOCIAL_FIRST_FETCH_MAX : SOCIAL_INCREMENTAL_INGEST_MAX,
    );

    try {
      const fetched = await this.upstream.fetchPosts({
        platform,
        userId: payload.userId,
        screenName: payload.screenName,
        sinceId: (payload.lastSeenPostId ?? '').trim() || null,
        maxItems,
      });
      const body = buildSocialIngestBody(payload.sourceId, fetched.items);
      body.fetchRunId = randomUUID();
      const summary = await this.ingest.ingestSocialBatch(body);
      const latestFromBatch = maxPostId(fetched.items.map((i) => i.guid ?? '').filter(Boolean));
      const result: Record<string, unknown> = {
        upserted: summary.upserted,
        itemsSkipped: summary.itemsSkipped,
        latestPostId: summary.latestPostId ?? latestFromBatch,
        platform,
        fetched: fetched.fetched,
        fetchRunId: body.fetchRunId,
        upstream: this.upstream.id,
        ...(fetched.meta ?? {}),
      };
      await this.touchSourceAfterCrawl(sourceId, result);
      await this.notifyCatchupMonitorsForSocialSource(sourceId);
      return result;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await this.touchSourceAfterFailedCrawl(sourceId, msg);
      await this.notifyCatchupMonitorsForSocialSource(sourceId);
      throw e;
    }
  }

  async touchSourceAfterCrawl(
    sourceId: string,
    resultSummary?: Record<string, unknown> | null,
  ): Promise<void> {
    const src = await this.sourceModel
      .findById(sourceId)
      .select({ pollIntervalSec: 1, monitoredByCount: 1, kind: 1, crawl: 1 })
      .exec();
    if (!src) return;

    const sp = this.systemSettings.getCached().sourcePoll;
    const b = pollIntervalBounds({
      defaultSec: sp.defaultSec,
      unmonitoredDefaultSec: sp.unmonitoredDefaultSec,
    });
    const intervalSec = resolveEffectivePollIntervalSec({
      pollIntervalSec: src.pollIntervalSec,
      monitoredByCount: src.monitoredByCount,
      bounds: b,
    });
    const now = new Date();
    const next = new Date(Date.now() + intervalSec * 1000);
    const $set: Record<string, unknown> = {
      lastPolledAt: now,
      nextPollAt: next,
      'crawl.lastSuccessAt': now,
      'crawl.lastError': '',
    };

    const latestPostId =
      typeof resultSummary?.latestPostId === 'string' ? resultSummary.latestPostId.trim() : '';
    if (latestPostId) {
      const cur = src.crawl?.cursor ?? '0';
      $set['crawl.cursor'] = defaultPickNewerPostId(cur, latestPostId);
    }

    await this.sourceModel.updateOne({ _id: src._id }, { $set }).exec();
  }

  async touchSourceAfterFailedCrawl(sourceId: string, errorMessage?: string): Promise<void> {
    const src = await this.sourceModel
      .findById(sourceId)
      .select({ pollIntervalSec: 1, monitoredByCount: 1, kind: 1 })
      .exec();
    if (!src) return;
    const sp = this.systemSettings.getCached().sourcePoll;
    const b = pollIntervalBounds({
      defaultSec: sp.defaultSec,
      unmonitoredDefaultSec: sp.unmonitoredDefaultSec,
    });
    const intervalSec = resolveEffectivePollIntervalSec({
      pollIntervalSec: src.pollIntervalSec,
      monitoredByCount: src.monitoredByCount,
      bounds: b,
    });
    const now = new Date();
    const next = new Date(now.getTime() + intervalSec * 1000);
    await this.sourceModel
      .updateOne(
        { _id: src._id },
        {
          $set: {
            nextPollAt: next,
            'crawl.lastErrorAt': now,
            'crawl.lastError': String(errorMessage ?? 'crawl_social_failed').trim().slice(0, 500),
          },
        },
      )
      .exec();
  }

  async notifyCatchupMonitorsForSocialSource(sourceId: string): Promise<void> {
    if (!this.monitorModel || !this.scheduler) return;
    const sid = String(sourceId ?? '').trim();
    if (!Types.ObjectId.isValid(sid)) return;
    const sourceOid = new Types.ObjectId(sid);

    const monitors = await this.monitorModel
      .find({
        deletedAt: null,
        baselineStatus: 'catching_up',
        baselineCatchupSourceIds: sourceOid,
      })
      .select({ _id: 1, baselineCatchupSourceIds: 1 })
      .lean()
      .exec();
    if (!monitors.length) return;

    const allWaitIds = [
      ...new Set(
        monitors.flatMap((m) => (m.baselineCatchupSourceIds ?? []).map((id) => String(id))),
      ),
    ].filter((id) => Types.ObjectId.isValid(id));
    if (!allWaitIds.length) return;

    const sourceDocs = await this.sourceModel
      .find({ _id: { $in: allWaitIds.map((id) => new Types.ObjectId(id)) } })
      .select({ _id: 1, 'crawl.lastSuccessAt': 1, 'crawl.lastErrorAt': 1 })
      .lean()
      .exec();
    const finishedIds = new Set<string>();
    for (const src of sourceDocs) {
      const crawl = (src as { crawl?: { lastSuccessAt?: Date | null; lastErrorAt?: Date | null } })
        .crawl;
      if (crawl?.lastSuccessAt != null || crawl?.lastErrorAt != null) {
        finishedIds.add(String(src._id));
      }
    }

    for (const mon of monitors) {
      const waitIds = (mon.baselineCatchupSourceIds ?? []).map((id) => String(id));
      const allDone = waitIds.every((id) => finishedIds.has(id));
      if (!allDone) continue;
      await this.scheduler
        .enqueue({
          type: 'reindex_monitor',
          trigger: 'pipeline',
          payload: {
            monitorId: String(mon._id),
            backfill: false,
            settleCatchup: true,
          },
        })
        .catch(() => undefined);
    }
  }
}
