import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { SystemSettingsService } from '../system-settings/system-settings.service';
import { LoggerService } from '../logger';
import { JobQueueAdapter } from '../job-center/job-queue.adapter';
import { cosineSimilarity } from './feed-similarity.util';
import { FeedItem, FeedItemDocument } from './schemas/feed-item.schema';

export type ResolveClusterResult = {
  clusterId: Types.ObjectId;
  simEmbedTitle: number[];
  bestSimilarity: number;
  merged: boolean;
};

type CandidateRow = {
  _id: Types.ObjectId;
  publishedAt: Date;
  clusterId: Types.ObjectId | null;
  simEmbedTitle: number[];
};

const CLUSTER_LOCK_KEY = 'clueark:lock:feed_incremental_cluster';
const CLUSTER_LOCK_TTL_MS = 120_000;
const CLUSTER_LOCK_WAIT_MS = 60_000;
const CLUSTER_LOCK_RETRY_MS = 25;

@Injectable()
export class FeedIncrementalClusterService {
  private readonly logger: LoggerService;

  constructor(
    @InjectModel(FeedItem.name) private readonly feedItemModel: Model<FeedItemDocument>,
    private readonly systemSettings: SystemSettingsService,
    private readonly jobQueue: JobQueueAdapter,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(FeedIncrementalClusterService.name);
  }

  private candidateCap(): number {
    return this.systemSettings.getCached().cluster.candidateCap;
  }

  /**
   * Single-item pipeline: compare title embedding to recent candidates; write clusterId + simEmbedTitle.
   * New event clusterId = own _id; merged cluster uses candidate.clusterId ?? candidate._id.
   * Redis lock serializes across workers to avoid cluster splits.
   */
  async resolveAndPersist(
    feedItemId: Types.ObjectId,
    publishedAt: Date,
    titleVector: number[],
  ): Promise<ResolveClusterResult> {
    const token = `${process.pid}:${Date.now()}:${Math.random().toString(36).slice(2, 10)}`;
    await this.acquireClusterLock(token);
    try {
      return await this.resolveAndPersistInner(feedItemId, publishedAt, titleVector);
    } finally {
      await this.releaseClusterLock(token);
    }
  }

  /**
   * Batch incremental clustering (baseline micro-batch embed): one lock, one candidate query, in-memory merge (in-batch), one bulkWrite.
   */
  async resolveBatchAndPersist(
    items: Array<{ feedItemId: Types.ObjectId; publishedAt: Date; titleVector: number[] }>,
  ): Promise<Map<string, Types.ObjectId>> {
    const out = new Map<string, Types.ObjectId>();
    if (!items.length) return out;

    const token = `${process.pid}:${Date.now()}:${Math.random().toString(36).slice(2, 10)}`;
    await this.acquireClusterLock(token);
    try {
      const p = this.systemSettings.getResolvedClusterParams();
      const lookbackMs = p.lookbackDays * 86400000;
      const maxPairMs = p.maxPairHours * 3600000;
      const cutoff = new Date(Date.now() - lookbackMs);
      const thr = p.simTitle;
      const cap = this.candidateCap();

      const excludeOids = items.map((it) => it.feedItemId);
      const candidates = (await this.feedItemModel
        .find({
          _id: { $nin: excludeOids },
          createdAt: { $gte: cutoff },
          'simEmbedTitle.0': { $exists: true },
        })
        .select({ _id: 1, publishedAt: 1, clusterId: 1, simEmbedTitle: 1 })
        .sort({ createdAt: -1 })
        .limit(cap)
        .lean()
        .exec()) as unknown as CandidateRow[];

      const now = new Date();
      const sorted = [...items].sort(
        (a, b) => a.publishedAt.getTime() - b.publishedAt.getTime(),
      );
      const ops: Array<{
        updateOne: {
          filter: { _id: Types.ObjectId };
          update: { $set: Record<string, unknown> };
        };
      }> = [];

      for (const row of sorted) {
        const itemMs = row.publishedAt.getTime();
        let bestSim = 0;
        let best: CandidateRow | null = null;
        for (let i = 0; i < candidates.length; i++) {
          const c = candidates[i];
          const dt = Math.abs(c.publishedAt.getTime() - itemMs);
          if (dt > maxPairMs) continue;
          const sim = cosineSimilarity(row.titleVector, c.simEmbedTitle);
          if (sim > bestSim) {
            bestSim = sim;
            best = c;
          }
        }
        const clusterId =
          best && bestSim >= thr
            ? ((best.clusterId ?? best._id) as Types.ObjectId)
            : row.feedItemId;
        out.set(String(row.feedItemId), clusterId);
        candidates.unshift({
          _id: row.feedItemId,
          publishedAt: row.publishedAt,
          clusterId,
          simEmbedTitle: row.titleVector,
        });
        ops.push({
          updateOne: {
            filter: { _id: row.feedItemId },
            update: {
              $set: {
                simEmbedTitle: row.titleVector,
                clusterId,
                pipelineStatus: 'embedded',
                embeddedAt: now,
              },
            },
          },
        });
      }

      if (ops.length) {
        await this.feedItemModel.bulkWrite(ops, { ordered: false });
      }
      return out;
    } finally {
      await this.releaseClusterLock(token);
    }
  }

  private async acquireClusterLock(token: string): Promise<void> {
    const redis = this.jobQueue.getConnection();
    const deadline = Date.now() + CLUSTER_LOCK_WAIT_MS;
    while (Date.now() < deadline) {
      const ok = await redis.set(CLUSTER_LOCK_KEY, token, 'PX', CLUSTER_LOCK_TTL_MS, 'NX');
      if (ok === 'OK') return;
      await new Promise((r) => setTimeout(r, CLUSTER_LOCK_RETRY_MS));
    }
    throw new Error('feed_cluster_lock_timeout');
  }

  private async releaseClusterLock(token: string): Promise<void> {
    const redis = this.jobQueue.getConnection();
    const script = `
      if redis.call("get", KEYS[1]) == ARGV[1] then
        return redis.call("del", KEYS[1])
      end
      return 0
    `;
    try {
      await redis.eval(script, 1, CLUSTER_LOCK_KEY, token);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.warn(`event=cluster_lock_release_failed err=${msg}`);
    }
  }

  private async resolveAndPersistInner(
    feedItemId: Types.ObjectId,
    publishedAt: Date,
    titleVector: number[],
  ): Promise<ResolveClusterResult> {
    const p = this.systemSettings.getResolvedClusterParams();
    const lookbackMs = p.lookbackDays * 86400000;
    const maxPairMs = p.maxPairHours * 3600000;
    const cutoff = new Date(Date.now() - lookbackMs);
    const thr = p.simTitle;
    const cap = this.candidateCap();

    const candidates = (await this.feedItemModel
      .find({
        _id: { $ne: feedItemId },
        createdAt: { $gte: cutoff },
        'simEmbedTitle.0': { $exists: true },
      })
      .select({ _id: 1, publishedAt: 1, clusterId: 1, simEmbedTitle: 1 })
      .sort({ createdAt: -1 })
      .limit(cap)
      .lean()
      .exec()) as unknown as CandidateRow[];

    const itemMs = publishedAt.getTime();
    let bestSim = 0;
    let best: CandidateRow | null = null;

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const dt = Math.abs(c.publishedAt.getTime() - itemMs);
      if (dt > maxPairMs) continue;
      const sim = cosineSimilarity(titleVector, c.simEmbedTitle);
      if (sim > bestSim) {
        bestSim = sim;
        best = c;
      }
    }

    let clusterId: Types.ObjectId;
    let merged = false;
    if (best && bestSim >= thr) {
      clusterId = (best.clusterId ?? best._id) as Types.ObjectId;
      merged = true;
    } else {
      clusterId = feedItemId;
    }

    await this.feedItemModel
      .updateOne(
        { _id: feedItemId },
        { $set: { simEmbedTitle: titleVector, clusterId } },
      )
      .exec();

    this.logger.debug(
      `event=incremental_cluster feedItemId=${String(feedItemId)} clusterId=${String(clusterId)} merged=${merged} bestSim=${bestSim.toFixed(4)} thr=${thr} candidates=${candidates.length}`,
    );

    return {
      clusterId,
      simEmbedTitle: titleVector,
      bestSimilarity: bestSim,
      merged,
    };
  }
}
