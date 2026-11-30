import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { LoggerService } from '../logger';
import {
  JOB_QUEUE_ATTEMPTS,
  JOB_CRAWL_SOCIAL_ATTEMPTS,
  JOB_CRAWL_SOCIAL_BACKOFF_MS,
  JOB_ITEM_READY_ATTEMPTS,
  JOB_ITEM_READY_BACKOFF_MS,
  JOB_SEND_PUSH_ATTEMPTS,
  JOB_SEND_PUSH_BACKOFF_MS,
  JOB_SEND_EMAIL_ATTEMPTS,
  JOB_SEND_EMAIL_BACKOFF_MS,
  JOB_LOCALIZE_DEVELOPMENTS_ATTEMPTS,
  JOB_LOCALIZE_DEVELOPMENTS_BACKOFF_MS,
  JOB_EXTRACT_EVIDENCE_IMAGE_ATTEMPTS,
  JOB_EXTRACT_EVIDENCE_IMAGE_BACKOFF_MS,
  JOB_TYPE_TO_BULL_NAME,
  JOB_TYPE_TO_QUEUE,
  defaultJobPriorityForType,
} from './job.constants';
import { buildDedupeKey, extractIndexFields } from './job-dedupe.util';
import { JobQueueAdapter } from './job-queue.adapter';
import { JobLifecycleService } from './job-lifecycle.service';
import { Job, JobDocument } from './schemas/job.schema';
import { ACTIVE_JOB_STATUSES } from './job.constants';
import type { EnqueueInput, EnqueueResult, WorkerKind } from './job.types';

@Injectable()
export class JobSchedulerService {
  private readonly logger: LoggerService;

  constructor(
    @InjectModel(Job.name) private readonly jobModel: Model<JobDocument>,
    private readonly adapter: JobQueueAdapter,
    private readonly lifecycle: JobLifecycleService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(JobSchedulerService.name);
  }

  async enqueue(input: EnqueueInput): Promise<EnqueueResult> {
    const dedupeKey = buildDedupeKey(input);
    if (dedupeKey) {
      const existing = await this.jobModel
        .findOne({ dedupeKey, status: { $in: [...ACTIVE_JOB_STATUSES] } })
        .select({ _id: 1 })
        .lean()
        .exec();
      if (existing) {
        this.logger.debug(
          `event=job_skip_dedupe type=${input.type} dedupeKey=${dedupeKey} existingJobId=${String(existing._id)}`,
        );
        return { jobId: String(existing._id), skipped: true };
      }
    }

    const queue = JOB_TYPE_TO_QUEUE[input.type];
    const bullName = JOB_TYPE_TO_BULL_NAME[input.type];
    const idx = extractIndexFields(input.type, input.payload as Record<string, unknown>);
    const priority = input.priority ?? defaultJobPriorityForType(input.type);
    const scheduledAt =
      input.scheduledAt ??
      (input.delayMs && input.delayMs > 0
        ? new Date(Date.now() + Math.floor(input.delayMs))
        : new Date());
    const workerKind: WorkerKind = 'backend';
    const maxAttempts =
      input.maxAttempts ??
      (input.type === 'crawl_social'
        ? JOB_CRAWL_SOCIAL_ATTEMPTS
        : input.type === 'item_ready'
          ? JOB_ITEM_READY_ATTEMPTS
          : input.type === 'send_push'
            ? JOB_SEND_PUSH_ATTEMPTS
            : input.type === 'send_email'
              ? JOB_SEND_EMAIL_ATTEMPTS
              : input.type === 'localize_developments'
                ? JOB_LOCALIZE_DEVELOPMENTS_ATTEMPTS
                : input.type === 'extract_evidence_image'
                      ? JOB_EXTRACT_EVIDENCE_IMAGE_ATTEMPTS
                      : JOB_QUEUE_ATTEMPTS);

    let doc: JobDocument;
    try {
      doc = await this.jobModel.create({
        type: input.type,
        status: 'pending',
        queue,
        trigger: input.trigger,
        payload: input.payload,
        dedupeKey,
        bullJobId: null,
        parentJobId: input.parentJobId && Types.ObjectId.isValid(input.parentJobId)
          ? new Types.ObjectId(input.parentJobId)
          : null,
        sourceId: idx.sourceId ? new Types.ObjectId(idx.sourceId) : null,
        monitorId: idx.monitorId ? new Types.ObjectId(idx.monitorId) : null,
        feedItemId: idx.feedItemId ? new Types.ObjectId(idx.feedItemId) : null,
        userId: null,
        attempts: 0,
        maxAttempts,
        priority,
        resultSummary: null,
        errorMessage: '',
        workerKind,
        scheduledAt,
        queuedAt: null,
        startedAt: null,
        completedAt: null,
        durationMs: null,
      });
    } catch (e: unknown) {
      // E11000: dedupeKey partial unique — concurrent enqueue won the race
      if ((e as { code?: number })?.code === 11000 && dedupeKey) {
        const existing = await this.jobModel
          .findOne({ dedupeKey, status: { $in: [...ACTIVE_JOB_STATUSES] } })
          .select({ _id: 1 })
          .lean()
          .exec();
        if (existing) {
          this.logger.debug(
            `event=job_skip_dedupe_race type=${input.type} dedupeKey=${dedupeKey} existingJobId=${String(existing._id)}`,
          );
          return { jobId: String(existing._id), skipped: true };
        }
      }
      throw e;
    }

    const mongoJobId = String(doc._id);

    try {
      await this.adapter.add(
        queue,
        bullName,
        { mongoJobId, ...input.payload },
        {
          jobId: mongoJobId,
          priority,
          attempts: maxAttempts,
          delayMs: input.delayMs,
          backoffMs:
            input.type === 'crawl_social'
              ? JOB_CRAWL_SOCIAL_BACKOFF_MS
              : input.type === 'item_ready'
                ? JOB_ITEM_READY_BACKOFF_MS
                : input.type === 'send_push'
                  ? JOB_SEND_PUSH_BACKOFF_MS
                  : input.type === 'send_email'
                    ? JOB_SEND_EMAIL_BACKOFF_MS
                    : input.type === 'localize_developments'
                      ? JOB_LOCALIZE_DEVELOPMENTS_BACKOFF_MS
                      : input.type === 'extract_evidence_image'
                            ? JOB_EXTRACT_EVIDENCE_IMAGE_BACKOFF_MS
                            : undefined,
        },
      );
      await this.lifecycle.markQueued(mongoJobId, mongoJobId);
      this.logger.debug(
        `event=job_enqueued jobId=${mongoJobId} type=${input.type} queue=${queue} trigger=${input.trigger} dedupeKey=${dedupeKey ?? ''}`,
      );
      return { jobId: mongoJobId, skipped: false };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.error(`event=job_enqueue_failed jobId=${mongoJobId} type=${input.type} err=${msg}`);
      await this.jobModel
        .updateOne(
          { _id: doc._id },
          { $set: { status: 'failed', errorMessage: msg.slice(0, 4000), completedAt: new Date() } },
        )
        .exec();
      throw e;
    }
  }

  async enqueueProcessNewItem(
    feedItemId: string,
    sourceId: string,
    opts: {
      trigger: EnqueueInput['trigger'];
      parentJobId?: string;
      notificationMode?: 'realtime' | 'historical_backfill';
    },
  ): Promise<EnqueueResult> {
    return this.enqueue({
      type: 'process_new_item',
      payload: {
        feedItemId,
        sourceId,
        ...(opts.notificationMode ? { notificationMode: opts.notificationMode } : {}),
      },
      trigger: opts.trigger,
      parentJobId: opts.parentJobId,
    });
  }

  async enqueueItemReady(
    payload: import('./job.types').ItemReadyPayload,
    opts: { trigger: EnqueueInput['trigger']; parentJobId?: string },
  ): Promise<EnqueueResult> {
    return this.enqueue({
      type: 'item_ready',
      payload,
      trigger: opts.trigger,
      parentJobId: opts.parentJobId,
    });
  }

  async enqueueReindexMonitor(
    monitorId: string,
    backfill = true,
    opts?: {
      trigger?: EnqueueInput['trigger'];
      parentJobId?: string;
    },
  ): Promise<EnqueueResult> {
    return this.enqueue({
      type: 'reindex_monitor',
      payload: {
        monitorId,
        backfill,
      },
      trigger: opts?.trigger ?? 'api',
      parentJobId: opts?.parentJobId,
    });
  }

  async enqueueReindexFeedEmbeddings(
    payload: import('./job.types').ReindexFeedEmbeddingsPayload = {},
    opts?: { trigger?: EnqueueInput['trigger']; parentJobId?: string },
  ): Promise<EnqueueResult> {
    return this.enqueue({
      type: 'reindex_feed_embeddings',
      payload,
      trigger: opts?.trigger ?? 'manual',
      parentJobId: opts?.parentJobId,
      dedupeKey: `reindex_feed_emb:${payload.publishedAfter ?? 'default'}:${payload.afterId ?? 'start'}`,
    });
  }

  async enqueueLocalizeDevelopments(
    monitorId: string,
    localeOrLocales: string | string[],
    opts?: {
      trigger?: EnqueueInput['trigger'];
      developmentIds?: string[];
      recentLimit?: number;
      /** Single development body fingerprint; bypass dedupe after rewrite */
      sourceHash?: string;
    },
  ): Promise<EnqueueResult> {
    const locales = [
      ...new Set(
        (Array.isArray(localeOrLocales) ? localeOrLocales : [localeOrLocales])
          .map((x) => String(x).trim())
          .filter(Boolean),
      ),
    ];
    if (!locales.length) {
      return { jobId: '', skipped: true };
    }
    const ids = (opts?.developmentIds ?? []).map((id) => id.trim()).filter(Boolean);
    const recentLimit = opts?.recentLimit;
    const sourceHash = String(opts?.sourceHash ?? '').trim().slice(0, 32);
    return this.enqueue({
      type: 'localize_developments',
      payload: {
        monitorId,
        ...(locales.length === 1 ? { locale: locales[0] } : { locales }),
        ...(ids.length ? { developmentIds: ids } : {}),
        ...(recentLimit && recentLimit > 0 ? { recentLimit } : {}),
        ...(ids.length === 1 && sourceHash ? { sourceHash } : {}),
      },
      trigger: opts?.trigger ?? 'intel',
      maxAttempts: JOB_LOCALIZE_DEVELOPMENTS_ATTEMPTS,
    });
  }

  async enqueueExtractEvidenceImage(
    feedItemId: string,
    opts?: { delayMs?: number },
  ): Promise<EnqueueResult> {
    return this.enqueue({
      type: 'extract_evidence_image',
      payload: { feedItemId },
      trigger: 'pipeline',
      delayMs: opts?.delayMs,
      maxAttempts: JOB_EXTRACT_EVIDENCE_IMAGE_ATTEMPTS,
    });
  }

  /**
   * Monitor soft-delete: cancel pending monitor jobs and remove from BullMQ (active jobs skip via deletedAt in handler).
   */
  async cancelPendingForMonitor(monitorId: string): Promise<{ cancelled: number; bullRemoved: number }> {
    if (!Types.ObjectId.isValid(monitorId)) {
      return { cancelled: 0, bullRemoved: 0 };
    }
    const oid = new Types.ObjectId(monitorId);
    const rows = await this.jobModel
      .find({
        monitorId: oid,
        status: { $in: ['pending', 'queued'] },
      })
      .select({ _id: 1, queue: 1 })
      .lean()
      .exec();

    let cancelled = 0;
    let bullRemoved = 0;
    for (const row of rows) {
      const jobId = String(row._id);
      const removed = await this.adapter.removeJob(row.queue, jobId);
      if (removed) bullRemoved += 1;
      if (await this.lifecycle.markCancelled(jobId)) cancelled += 1;
    }

    if (cancelled > 0 || bullRemoved > 0) {
      this.logger.log(
        `event=monitor_jobs_cancelled monitorId=${monitorId} cancelled=${cancelled} bullRemoved=${bullRemoved}`,
      );
    }
    return { cancelled, bullRemoved };
  }
}
