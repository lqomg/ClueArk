import { Injectable, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { randomUUID } from 'crypto';
import { FeedIngestService } from '../feed-items/feed-ingest.service';
import { LoggerService } from '../logger';
import { Monitor, MonitorDocument } from '../monitors/schemas/monitor.schema';
import { JobSchedulerService } from '../job-center/job-scheduler.service';
import type { CrawlSocialPayload } from '../job-center/job.types';
import { SOCIAL_PLATFORM } from '../sources/social-platform';
import { Source, SourceDocument } from '../sources/schemas/source.schema';
import {
  pollIntervalBounds,
  resolveEffectivePollIntervalSec,
} from '../sources/source-poll-interval.util';
import { SystemSettingsService } from '../system-settings/system-settings.service';
import {
  buildSocialIngestBody,
  mapTruthPostsToIngestItems,
  mapXTweetsToIngestItems,
  maxPostId,
} from './social-fetch.mapper';
import {
  isTruthTrumpScreenName,
  TRUTH_TRUMP_SCREEN_NAME,
  TRUTH_TRUMP_USER_ID,
} from './truth-trump.constants';
import { TwidataTruthService } from './twidata-truth.service';
import { TwidataXService } from './twidata-x.service';
import { TwidataClient } from './twidata.client';

/** Hard cap on first-scan / incremental ingest rows (legacy crawler limit) */
const SOCIAL_FIRST_FETCH_MAX = 50;
const SOCIAL_INCREMENTAL_INGEST_MAX = 5;

@Injectable()
export class SocialFetchService {
  private readonly logger: LoggerService;

  constructor(
    private readonly client: TwidataClient,
    private readonly x: TwidataXService,
    private readonly truth: TwidataTruthService,
    private readonly ingest: FeedIngestService,
    private readonly systemSettings: SystemSettingsService,
    @InjectModel(Source.name) private readonly sourceModel: Model<SourceDocument>,
    loggerService: LoggerService,
    @Optional() @InjectModel(Monitor.name) private readonly monitorModel?: Model<MonitorDocument>,
    @Optional() private readonly scheduler?: JobSchedulerService,
  ) {
    this.logger = loggerService.createLogger(SocialFetchService.name);
  }

  isConfigured(): boolean {
    return this.client.isConfigured();
  }

  async runCrawlSocial(payload: CrawlSocialPayload): Promise<Record<string, unknown>> {
    if (!this.isConfigured()) {
      throw new Error('twidata_api_key_missing');
    }

    const sourceId = payload.sourceId;
    const isFirst =
      !(await this.sourceModel
        .findById(sourceId)
        .select({ 'social.lastSuccessAt': 1 })
        .lean()
        .exec())?.social?.lastSuccessAt;

    const maxItems = Math.min(
      payload.maxItems ?? (isFirst ? SOCIAL_FIRST_FETCH_MAX : SOCIAL_INCREMENTAL_INGEST_MAX),
      isFirst ? SOCIAL_FIRST_FETCH_MAX : SOCIAL_INCREMENTAL_INGEST_MAX,
    );

    try {
      let result: Record<string, unknown>;
      if (payload.platform === SOCIAL_PLATFORM.TRUTHSOCIAL) {
        result = await this.runTruth(payload, maxItems);
      } else {
        result = await this.runX(payload, maxItems);
      }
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

  private async runX(
    payload: CrawlSocialPayload,
    maxItems: number,
  ): Promise<Record<string, unknown>> {
    const screenName = payload.screenName.replace(/^@/, '').trim();
    const sinceId = (payload.lastSeenPostId ?? '').trim() || null;
    let tweets = await this.x.fetchUserTweets({
      screenName,
      sinceId,
      maxItems,
    });
    // Empty since_id on incremental is normal; empty search on first scan falls back to timeline
    if (!tweets.length && !sinceId) {
      this.logger.warn(
        `event=twidata_x_search_empty_fallback_timeline userId=${payload.userId} screen=${screenName}`,
      );
      tweets = await this.x.fetchUserTimeline({
        userId: payload.userId,
        maxItems,
      });
    }

    const items = mapXTweetsToIngestItems(tweets, screenName);
    const body = buildSocialIngestBody(payload.sourceId, items);
    const summary = await this.ingest.ingestSocialBatch(body);
    const latestFromBatch = maxPostId(items.map((i) => i.guid ?? '').filter(Boolean));
    return {
      upserted: summary.upserted,
      itemsSkipped: summary.itemsSkipped,
      latestPostId: summary.latestPostId ?? latestFromBatch,
      platform: SOCIAL_PLATFORM.X,
      fetched: tweets.length,
      fetchRunId: body.fetchRunId,
    };
  }

  private async runTruth(
    payload: CrawlSocialPayload,
    maxItems: number,
  ): Promise<Record<string, unknown>> {
    const sn = (payload.screenName || '').replace(/^@/, '').trim();
    if (!isTruthTrumpScreenName(sn) && payload.userId !== TRUTH_TRUMP_USER_ID) {
      throw new Error(`truthsocial_only_trump: got @${sn || payload.userId}`);
    }
    const sinceId = (payload.lastSeenPostId ?? '').trim() || null;
    const posts = await this.truth.fetchTrumpPosts({ sinceId, maxItems });
    const items = mapTruthPostsToIngestItems(posts);
    const body = buildSocialIngestBody(payload.sourceId, items);
    // ensure fetchRunId uniqueness even if mapper reused
    body.fetchRunId = randomUUID();
    const summary = await this.ingest.ingestSocialBatch(body);
    const latestFromBatch = maxPostId(items.map((i) => i.guid ?? '').filter(Boolean));
    return {
      upserted: summary.upserted,
      itemsSkipped: summary.itemsSkipped,
      latestPostId: summary.latestPostId ?? latestFromBatch,
      platform: SOCIAL_PLATFORM.TRUTHSOCIAL,
      account: TRUTH_TRUMP_SCREEN_NAME,
      fetched: posts.length,
      fetchRunId: body.fetchRunId,
    };
  }

  async touchSourceAfterCrawl(
    sourceId: string,
    resultSummary?: Record<string, unknown> | null,
  ): Promise<void> {
    const src = await this.sourceModel
      .findById(sourceId)
      .select({ pollIntervalSec: 1, monitoredByCount: 1, kind: 1, social: 1 })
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
    const $set: Record<string, unknown> = { lastPolledAt: now, nextPollAt: next };

    const latestPostId =
      typeof resultSummary?.latestPostId === 'string' ? resultSummary.latestPostId.trim() : '';
    if (src.kind === 'social') {
      $set['social.lastSuccessAt'] = now;
      $set['social.lastError'] = '';
      if (latestPostId) {
        const cur =
          (src.social as { lastSeenPostId?: string | null } | undefined)?.lastSeenPostId ?? '0';
        let nextId = latestPostId;
        try {
          nextId = BigInt(latestPostId) >= BigInt(cur || '0') ? latestPostId : cur;
        } catch {
          nextId = latestPostId;
        }
        $set['social.lastSeenPostId'] = nextId;
      }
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
    const patch: Record<string, unknown> = { nextPollAt: next };
    if (src.kind === 'social') {
      patch['social.lastErrorAt'] = now;
      patch['social.lastError'] = String(errorMessage ?? 'crawl_social_failed').trim().slice(0, 500);
    }
    await this.sourceModel.updateOne({ _id: src._id }, { $set: patch }).exec();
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
      .select({ _id: 1, 'social.lastSuccessAt': 1, 'social.lastErrorAt': 1 })
      .lean()
      .exec();
    const finishedIds = new Set<string>();
    for (const src of sourceDocs) {
      const social = (src as { social?: { lastSuccessAt?: Date | null; lastErrorAt?: Date | null } })
        .social;
      if (social?.lastSuccessAt != null || social?.lastErrorAt != null) {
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
