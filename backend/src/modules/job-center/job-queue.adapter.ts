import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { LoggerService } from '../logger';
import {
  BULLMQ_KEEP_COMPLETED_COUNT,
  BULLMQ_KEEP_FAILED_COUNT,
  JOB_QUEUE_ATTEMPTS,
} from './job.constants';

@Injectable()
export class JobQueueAdapter implements OnModuleDestroy {
  private readonly logger: LoggerService;
  private connection: IORedis | null = null;
  private readonly queues = new Map<string, Queue>();

  constructor(
    private readonly config: ConfigService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(JobQueueAdapter.name);
    const url = this.config.get<string>('REDIS_URL')?.trim();
    if (!url) {
      throw new Error('REDIS_URL 未配置，无法初始化任务队列');
    }
    this.connection = new IORedis(url, { maxRetriesPerRequest: null });
    this.logger.log('JobQueueAdapter 已初始化');
  }

  getConnection(): IORedis {
    return this.connection!;
  }

  private queue(name: string): Queue {
    let q = this.queues.get(name);
    if (!q) {
      q = new Queue(name, { connection: this.connection! });
      this.queues.set(name, q);
    }
    return q;
  }

  async add(
    queueName: string,
    jobName: string,
    data: Record<string, unknown>,
    opts: {
      jobId: string;
      priority?: number;
      attempts?: number;
      backoffMs?: number;
      delayMs?: number;
    },
  ): Promise<void> {
    const attempts = opts.attempts ?? JOB_QUEUE_ATTEMPTS;
    const delayMs =
      typeof opts.delayMs === 'number' && opts.delayMs > 0 ? Math.floor(opts.delayMs) : 0;
    await this.queue(queueName).add(jobName, data, {
      jobId: opts.jobId,
      priority: opts.priority ?? 0,
      attempts,
      ...(delayMs > 0 ? { delay: delayMs } : {}),
      ...(attempts > 1 && opts.backoffMs
        ? { backoff: { type: 'exponential' as const, delay: opts.backoffMs } }
        : {}),
      removeOnComplete: { count: BULLMQ_KEEP_COMPLETED_COUNT },
      removeOnFail: { count: BULLMQ_KEEP_FAILED_COUNT },
    });
  }

  /** Remove non-active BullMQ jobs (jobId is mongoJobId) */
  async removeJob(queueName: string, jobId: string): Promise<boolean> {
    const job = await this.queue(queueName).getJob(jobId);
    if (!job) return false;
    const state = await job.getState();
    if (state === 'active') return false;
    await job.remove();
    return true;
  }

  async onModuleDestroy(): Promise<void> {
    for (const q of this.queues.values()) {
      await q.close();
    }
    await this.connection?.quit();
  }
}
