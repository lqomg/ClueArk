import type { JobType } from './job.types';

export const QUEUE_INGEST = 'ingest';
export const QUEUE_CRAWL = 'crawl';
export const QUEUE_PIPELINE = 'pipeline';
export const QUEUE_INTEL = 'intel';
/** 进展本地化等（`localize_developments`） */
export const QUEUE_LOCALIZE = 'localize';
export const QUEUE_PUSH = 'push';

export const JOB_NAME_SOURCE_POLL = 'source_poll';
export const JOB_NAME_CRAWL_SOCIAL = 'crawl_social';
export const JOB_NAME_PROCESS_NEW_ITEM = 'process_new_item';
export const JOB_NAME_ITEM_READY = 'item_ready';
export const JOB_NAME_REINDEX_MONITOR = 'reindex_monitor';
export const JOB_NAME_REINDEX_FEED_EMBEDDINGS = 'reindex_feed_embeddings';
export const JOB_NAME_SEND_PUSH = 'send_push';
export const JOB_NAME_SEND_EMAIL = 'send_email';
export const JOB_NAME_LOCALIZE_DEVELOPMENTS = 'localize_developments';
export const JOB_NAME_EXTRACT_EVIDENCE_IMAGE = 'extract_evidence_image';
export const JOB_NAME_MONITOR_COVERAGE_REPAIR = 'monitor_coverage_repair';

export const ACTIVE_JOB_STATUSES = ['pending', 'queued', 'active'] as const;

/** 终态任务（可按保留期清理） */
export const TERMINAL_JOB_STATUSES = ['completed', 'failed', 'cancelled'] as const;

/** Mongo jobs 审计记录保留天数（终态任务超期清理；env JOB_RETENTION_DAYS 可覆盖） */
export const DEFAULT_JOB_RETENTION_DAYS = 14;
/** 每轮清理的单批删除条数 */
export const JOB_CLEANUP_BATCH_SIZE = 5_000;
/** 每轮清理最多执行的批次数（限制单次 Cron 的负载；剩余留到下一轮） */
export const JOB_CLEANUP_MAX_BATCHES = 20;

/** 补投尚未成功的 FCM / 推送投递 */
export const CRON_PUSH_DELIVERY_REQUEUE = 'clueark-push-delivery-requeue';
export const CRON_JOB_HISTORY_CLEANUP = 'clueark-job-history-cleanup';

export const JOB_TYPE_TO_QUEUE: Record<JobType, string> = {
  source_poll: QUEUE_INGEST,
  crawl_social: QUEUE_CRAWL,
  process_new_item: QUEUE_PIPELINE,
  item_ready: QUEUE_INTEL,
  reindex_monitor: QUEUE_PIPELINE,
  reindex_feed_embeddings: QUEUE_PIPELINE,
  send_push: QUEUE_PUSH,
  send_email: QUEUE_PUSH,
  localize_developments: QUEUE_LOCALIZE,
  extract_evidence_image: QUEUE_PIPELINE,
  monitor_coverage_repair: QUEUE_PIPELINE,
};

export const JOB_TYPE_TO_BULL_NAME: Record<JobType, string> = {
  source_poll: JOB_NAME_SOURCE_POLL,
  crawl_social: JOB_NAME_CRAWL_SOCIAL,
  process_new_item: JOB_NAME_PROCESS_NEW_ITEM,
  item_ready: JOB_NAME_ITEM_READY,
  reindex_monitor: JOB_NAME_REINDEX_MONITOR,
  reindex_feed_embeddings: JOB_NAME_REINDEX_FEED_EMBEDDINGS,
  send_push: JOB_NAME_SEND_PUSH,
  send_email: JOB_NAME_SEND_EMAIL,
  localize_developments: JOB_NAME_LOCALIZE_DEVELOPMENTS,
  extract_evidence_image: JOB_NAME_EXTRACT_EVIDENCE_IMAGE,
  monitor_coverage_repair: JOB_NAME_MONITOR_COVERAGE_REPAIR,
};

/** BullMQ 默认仅执行一次 */
export const JOB_QUEUE_ATTEMPTS = 1;

/** 社交抓取：瞬时网络 / Twidata 429 有限重试 */
export const JOB_CRAWL_SOCIAL_ATTEMPTS = 3;
export const JOB_CRAWL_SOCIAL_BACKOFF_MS = 8_000;

/** 各队列 Redis 内保留的最近 completed 条数（超出自动淘汰，Mongo jobs 审计不受影响） */
export const BULLMQ_KEEP_COMPLETED_COUNT = 2_000;
/** 各队列 Redis 内保留的最近 failed 条数 */
export const BULLMQ_KEEP_FAILED_COUNT = 5_000;
export const JOB_ITEM_READY_ATTEMPTS = 3;
export const JOB_ITEM_READY_BACKOFF_MS = 1000;
export const JOB_SEND_PUSH_ATTEMPTS = 5;
export const JOB_SEND_PUSH_BACKOFF_MS = 5000;
export const JOB_SEND_EMAIL_ATTEMPTS = 3;
export const JOB_SEND_EMAIL_BACKOFF_MS = 5000;
export const JOB_LOCALIZE_DEVELOPMENTS_ATTEMPTS = 2;
export const JOB_LOCALIZE_DEVELOPMENTS_BACKOFF_MS = 2000;
export const JOB_EXTRACT_EVIDENCE_IMAGE_ATTEMPTS = 2;
export const JOB_EXTRACT_EVIDENCE_IMAGE_BACKOFF_MS = 2000;

/**
 * BullMQ 优先级：数值越小越先执行（合法范围 1～2^21）。
 */
/** 用户触发的 reindex 等短任务 */
export const JOB_PRIORITY_PIPELINE_INTERACTIVE = 3;
/** item_ready：实时情报入口 */
export const JOB_PRIORITY_ITEM_READY = 3;
/** 进展后台翻译：localize 队列 */
export const JOB_PRIORITY_LOCALIZE_DEVELOPMENTS = 4;
export const JOB_PRIORITY_EXTRACT_EVIDENCE_IMAGE = 8;
export const JOB_PRIORITY_PIPELINE_DEFAULT = 5;
/** reindex backfill 批量 process_new_item */
export const JOB_PRIORITY_PIPELINE_BULK = 10;

export function defaultJobPriorityForType(type: JobType): number {
  switch (type) {
    case 'reindex_monitor':
      return JOB_PRIORITY_PIPELINE_INTERACTIVE;
    case 'reindex_feed_embeddings':
      return JOB_PRIORITY_PIPELINE_BULK;
    case 'process_new_item':
      return JOB_PRIORITY_PIPELINE_BULK;
    case 'item_ready':
      return JOB_PRIORITY_ITEM_READY;
    case 'localize_developments':
      return JOB_PRIORITY_LOCALIZE_DEVELOPMENTS;
    case 'extract_evidence_image':
      return JOB_PRIORITY_EXTRACT_EVIDENCE_IMAGE;
    case 'monitor_coverage_repair':
      return JOB_PRIORITY_PIPELINE_BULK;
    default:
      return JOB_PRIORITY_PIPELINE_DEFAULT;
  }
}
