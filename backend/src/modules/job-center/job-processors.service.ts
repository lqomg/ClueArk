import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Worker, type Job } from 'bullmq';
import { startWorkerHeartbeat, stopWorkerHeartbeat } from '../../bootstrap/worker-heartbeat';
import { SystemSettingsService } from '../system-settings/system-settings.service';
import { LoggerService } from '../logger';
import {
  JOB_NAME_PROCESS_NEW_ITEM,
  JOB_NAME_ITEM_READY,
  JOB_NAME_REINDEX_MONITOR,
  JOB_NAME_REINDEX_FEED_EMBEDDINGS,
  JOB_NAME_LOCALIZE_DEVELOPMENTS,
  JOB_NAME_EXTRACT_EVIDENCE_IMAGE,
  JOB_NAME_MONITOR_COVERAGE_REPAIR,
  JOB_NAME_SEND_PUSH,
  JOB_NAME_SEND_EMAIL,
  JOB_NAME_SOURCE_POLL,
  JOB_NAME_CRAWL_SOCIAL,
  QUEUE_LOCALIZE,
  QUEUE_INGEST,
  QUEUE_CRAWL,
  QUEUE_PIPELINE,
  QUEUE_INTEL,
  QUEUE_PUSH,
} from './job.constants';
import { JobHandlerService } from './job-handler.service';
import { JobLifecycleService } from './job-lifecycle.service';
import { bullJobDataSummary, extractLogContextFromBullJob, formatJobError } from './job-log.util';
import { extractSemanticJobFailure } from './job-result-failure.util';
import { JobQueueAdapter } from './job-queue.adapter';
import type {
  CrawlSocialPayload,
  ProcessNewItemPayload,
  ItemReadyPayload,
  ReindexMonitorPayload,
  LocalizeDevelopmentsPayload,
  ExtractEvidenceImagePayload,
  MonitorCoverageRepairPayload,
  SendPushPayload,
  SourcePollPayload,
} from './job.types';

type QueueConcurrencyKey = 'ingest' | 'pipeline' | 'intel' | 'localize' | 'push' | 'crawl';

const QUEUE_CONCURRENCY_MAP: ReadonlyArray<{ queue: string; key: QueueConcurrencyKey }> = [
  { queue: QUEUE_INGEST, key: 'ingest' },
  { queue: QUEUE_PIPELINE, key: 'pipeline' },
  { queue: QUEUE_INTEL, key: 'intel' },
  { queue: QUEUE_LOCALIZE, key: 'localize' },
  { queue: QUEUE_PUSH, key: 'push' },
  { queue: QUEUE_CRAWL, key: 'crawl' },
];

@Injectable()
export class JobProcessorsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger: LoggerService;
  private workers: Worker[] = [];
  private workerByQueue = new Map<string, Worker>();
  private appliedConcurrency = new Map<string, number>();
  private heartbeatTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly adapter: JobQueueAdapter,
    private readonly lifecycle: JobLifecycleService,
    private readonly handlers: JobHandlerService,
    private readonly systemSettings: SystemSettingsService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(JobProcessorsService.name);
  }

  private mongoJobId(job: Job): string {
    const d = job.data as { mongoJobId?: string };
    return d.mongoJobId ?? String(job.id);
  }

  private async runWithLifecycle(job: Job, fn: () => Promise<Record<string, unknown>>): Promise<void> {
    const jobId = this.mongoJobId(job);
    const existing = await this.lifecycle.findById(jobId);
    if (existing?.status === 'cancelled') {
      this.logger.debug(`event=job_skip_cancelled jobId=${jobId}`);
      return;
    }
    await this.lifecycle.markActive(jobId, job.attemptsMade + 1);
    try {
      const resultSummary = await fn();
      const semanticFailure = extractSemanticJobFailure(resultSummary, job.name);
      if (semanticFailure) {
        await this.lifecycle.markFailed(jobId, semanticFailure.message, {
          attempts: job.attemptsMade + 1,
          context: extractLogContextFromBullJob(job),
          resultSummary,
        });
        return;
      }
      await this.lifecycle.markCompleted(jobId, { resultSummary });
    } catch (e) {
      const errDetail = formatJobError(e);
      const attempts = job.attemptsMade + 1;
      const maxAttempts =
        typeof job.opts.attempts === 'number' && job.opts.attempts > 0
          ? job.opts.attempts
          : 1;
      if (attempts < maxAttempts) {
        await this.lifecycle.markRetrying(jobId, errDetail, {
          attempts,
          context: extractLogContextFromBullJob(job),
        });
      } else {
        await this.lifecycle.markFailed(jobId, errDetail, {
          attempts,
          context: extractLogContextFromBullJob(job),
        });
      }
      throw e;
    }
  }

  private attachWorkerLogging(worker: Worker, queueName: string): void {
    worker.on('failed', (job, err) => {
      const errDetail = formatJobError(err);
      this.logger.error(
        `event=bull_failed queue=${queueName} bullId=${job?.id} err=${errDetail}${bullJobDataSummary(job)}`,
        err.stack,
      );
    });
  }

  private registerWorker(queueName: string, worker: Worker, concurrency: number): void {
    this.attachWorkerLogging(worker, queueName);
    this.workers.push(worker);
    this.workerByQueue.set(queueName, worker);
    this.appliedConcurrency.set(queueName, concurrency);
  }

  async onModuleInit(): Promise<void> {
    await this.systemSettings.get();
    const connection = this.adapter.getConnection();
    const q = this.systemSettings.getCached().worker.queues;

    const ingestWorker = new Worker(
      QUEUE_INGEST,
      async (job) => {
        if (job.name === JOB_NAME_SOURCE_POLL) {
          const payload = job.data as SourcePollPayload & { mongoJobId: string };
          const { mongoJobId: _m, ...rest } = payload;
          await this.runWithLifecycle(job, () => this.handlers.handleSourcePoll(rest));
        }
      },
      { connection, concurrency: q.ingest },
    );
    this.registerWorker(QUEUE_INGEST, ingestWorker, q.ingest);

    const crawlWorker = new Worker(
      QUEUE_CRAWL,
      async (job) => {
        if (job.name === JOB_NAME_CRAWL_SOCIAL) {
          const { mongoJobId: _m, ...payload } = job.data as CrawlSocialPayload & {
            mongoJobId: string;
          };
          await this.runWithLifecycle(job, () => this.handlers.handleCrawlSocial(payload));
        } else {
          throw new Error(`unsupported_crawl_job:${job.name}`);
        }
      },
      { connection, concurrency: q.crawl },
    );
    this.registerWorker(QUEUE_CRAWL, crawlWorker, q.crawl);

    const pipelineWorker = new Worker(
      QUEUE_PIPELINE,
      async (job) => {
        const mongoJobId = this.mongoJobId(job);
        if (job.name === JOB_NAME_PROCESS_NEW_ITEM) {
          const { mongoJobId: _m, ...payload } = job.data as ProcessNewItemPayload & {
            mongoJobId: string;
          };
          await this.runWithLifecycle(job, () =>
            this.handlers.handleProcessNewItem(payload, mongoJobId),
          );
        } else if (job.name === JOB_NAME_REINDEX_MONITOR) {
          const { mongoJobId: _m, ...payload } = job.data as ReindexMonitorPayload & {
            mongoJobId: string;
          };
          await this.runWithLifecycle(job, () =>
            this.handlers.handleReindexMonitor(payload, mongoJobId),
          );
        } else if (job.name === JOB_NAME_REINDEX_FEED_EMBEDDINGS) {
          const { mongoJobId: _m, ...payload } = job.data as import('./job.types').ReindexFeedEmbeddingsPayload & {
            mongoJobId: string;
          };
          await this.runWithLifecycle(job, () =>
            this.handlers.handleReindexFeedEmbeddings(payload, mongoJobId),
          );
        } else if (job.name === JOB_NAME_EXTRACT_EVIDENCE_IMAGE) {
          const { mongoJobId: _m, ...payload } = job.data as ExtractEvidenceImagePayload & {
            mongoJobId: string;
          };
          await this.runWithLifecycle(job, () => this.handlers.handleExtractEvidenceImage(payload));
        } else if (job.name === JOB_NAME_MONITOR_COVERAGE_REPAIR) {
          const { mongoJobId: _m, ...payload } = job.data as MonitorCoverageRepairPayload & {
            mongoJobId: string;
          };
          await this.runWithLifecycle(job, () =>
            this.handlers.handleMonitorCoverageRepair(payload),
          );
        }
      },
      { connection, concurrency: q.pipeline },
    );
    this.registerWorker(QUEUE_PIPELINE, pipelineWorker, q.pipeline);

    const intelWorker = new Worker(
      QUEUE_INTEL,
      async (job) => {
        const mongoJobId = this.mongoJobId(job);
        if (job.name === JOB_NAME_ITEM_READY) {
          const { mongoJobId: _m, ...payload } = job.data as ItemReadyPayload & {
            mongoJobId: string;
          };
          await this.runWithLifecycle(job, () =>
            this.handlers.handleItemReady(payload, mongoJobId),
          );
        } else {
          throw new Error(`unsupported_intel_job:${job.name}`);
        }
      },
      { connection, concurrency: q.intel },
    );
    this.registerWorker(QUEUE_INTEL, intelWorker, q.intel);

    const localizeWorker = new Worker(
      QUEUE_LOCALIZE,
      async (job) => {
        if (job.name === JOB_NAME_LOCALIZE_DEVELOPMENTS) {
          const { mongoJobId: _m, ...payload } = job.data as LocalizeDevelopmentsPayload & {
            mongoJobId: string;
          };
          await this.runWithLifecycle(job, () => this.handlers.handleLocalizeDevelopments(payload));
        } else {
          throw new Error(`unsupported_localize_job:${job.name}`);
        }
      },
      { connection, concurrency: q.localize },
    );
    this.registerWorker(QUEUE_LOCALIZE, localizeWorker, q.localize);

    const pushWorker = new Worker(
      QUEUE_PUSH,
      async (job) => {
        if (job.name === JOB_NAME_SEND_PUSH) {
          const { mongoJobId: _m, ...payload } = job.data as SendPushPayload & { mongoJobId: string };
          await this.runWithLifecycle(job, () => this.handlers.handleSendPush(payload));
        } else if (job.name === JOB_NAME_SEND_EMAIL) {
          const { mongoJobId: _m, ...payload } = job.data as import('./job.types').SendEmailPayload & {
            mongoJobId: string;
          };
          await this.runWithLifecycle(job, () => this.handlers.handleSendEmail(payload));
        } else {
          throw new Error(`unsupported_push_queue_job:${job.name}`);
        }
      },
      { connection, concurrency: q.push },
    );
    this.registerWorker(QUEUE_PUSH, pushWorker, q.push);

    this.heartbeatTimer = startWorkerHeartbeat(connection);
    this.logger.log(
      `JobProcessors 已启动 queues=6 ingest=${q.ingest} pipeline=${q.pipeline} intel=${q.intel} localize=${q.localize} push=${q.push} crawl=${q.crawl}`,
    );
  }

  async applyQueueConcurrency(): Promise<void> {
    const q = this.systemSettings.getCached().worker.queues;
    for (const { queue, key } of QUEUE_CONCURRENCY_MAP) {
      const next = q[key];
      const prev = this.appliedConcurrency.get(queue);
      if (prev === next) continue;
      const worker = this.workerByQueue.get(queue);
      if (!worker) continue;
      worker.concurrency = next;
      this.appliedConcurrency.set(queue, next);
      this.logger.log(`event=queue_concurrency_updated queue=${queue} concurrency=${next}`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    stopWorkerHeartbeat(this.heartbeatTimer);
    this.heartbeatTimer = null;
    for (const w of this.workers) {
      await w.close();
    }
    this.logger.log('JobProcessors 已关闭');
  }
}
