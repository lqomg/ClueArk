export const JOB_TYPES = [
  'source_poll',
  'crawl_social',
  'process_new_item',
  'item_ready',
  'reindex_monitor',
  'reindex_feed_embeddings',
  'send_push',
  'send_email',
  'localize_developments',
  'extract_evidence_image',
  'monitor_coverage_repair',
] as const;

export type JobType = (typeof JOB_TYPES)[number];

export const JOB_STATUSES = [
  'pending',
  'queued',
  'active',
  'completed',
  'failed',
  'cancelled',
] as const;

export type JobStatus = (typeof JOB_STATUSES)[number];

export const JOB_TRIGGERS = ['cron', 'api', 'pipeline', 'intel', 'startup', 'manual'] as const;

export type JobTrigger = (typeof JOB_TRIGGERS)[number];

export const WORKER_KINDS = ['backend'] as const;

export type WorkerKind = (typeof WORKER_KINDS)[number];

export type SourcePollPayload = {
  sourceId: string;
  kind: 'rss' | 'web';
  feedUrl?: string;
  web?: {
    url: string;
    mode?: 'list' | 'sitemap' | 'single_page';
    listItemSelector?: string;
    linkSelector?: string;
    titleSelector?: string;
    summarySelector?: string;
    publishedAtSelector?: string;
    includePatterns?: string[];
    excludePatterns?: string[];
  };
};

export type CrawlSocialPayload = {
  sourceId: string;
  platform: 'x' | 'truthsocial';
  userId: string;
  screenName: string;
  lastSeenPostId?: string | null;
  maxItems?: number;
};

export type ProcessNewItemPayload = {
  feedItemId: string;
  sourceId: string;
  /** reindex catch-up 等：下游 item.ready 继承，避免历史条目 realtime 推送 */
  notificationMode?: 'realtime' | 'historical_backfill';
};

export type ItemReadyPayload = {
  feedItemId: string;
  sourceId: string;
  clusterId: string;
  publishedAt: string;
  notificationMode?: 'realtime' | 'historical_backfill';
};

export type ReindexMonitorPayload = {
  monitorId: string;
  backfill?: boolean;
  /** 二阶段社交信源首抓结算：执行 CreationBaselineService.settleCatchup */
  settleCatchup?: boolean;
};

/** One-time / ops: re-embed feed items as title+summary without emitting item.ready. */
export type ReindexFeedEmbeddingsPayload = {
  /** ISO date; default: now - 30d */
  publishedAfter?: string;
  /** ISO date; optional upper bound */
  publishedBefore?: string;
  /** Max items this job processes before enqueueing a continuation (default 200, max 500). */
  batchLimit?: number;
  /** Pagination cursor (feed item ObjectId string). */
  afterId?: string;
};

export type SendPushPayload = { userId: string; notificationId: string };

export type SendEmailPayload = { userId: string; notificationId: string };

/** 进展标题/摘要后台翻译（官方/订阅预热，不走 HTTP 读路径） */
export type LocalizeDevelopmentsPayload = {
  monitorId: string;
  /** 单目标语言；与 `locales` 同时存在时以 `locales` 为准 */
  locale?: string;
  /** 多目标语言（官方进展一次任务写多语）；优先于 `locale` */
  locales?: string[];
  /** 指定进展；缺省则翻译该监控最近若干条 */
  developmentIds?: string[];
  recentLimit?: number;
  /**
   * 单条进展原文指纹（title+summary）。写入 dedupeKey，避免正文改写后
   * 仍命中旧任务去重而跳过重译。
   */
  sourceHash?: string;
};

export type ExtractEvidenceImagePayload = {
  feedItemId: string;
};

export type MonitorCoverageRepairPayload = {
  monitorId: string;
};

export type JobPayload =
  | SourcePollPayload
  | CrawlSocialPayload
  | Record<string, unknown>
  | ProcessNewItemPayload
  | ItemReadyPayload
  | ReindexMonitorPayload
  | ReindexFeedEmbeddingsPayload
  | SendPushPayload
  | SendEmailPayload
  | LocalizeDevelopmentsPayload
  | ExtractEvidenceImagePayload
  | MonitorCoverageRepairPayload;

export type EnqueueInput = {
  type: JobType;
  payload: JobPayload;
  trigger: JobTrigger;
  priority?: number;
  dedupeKey?: string;
  parentJobId?: string;
  scheduledAt?: Date;
  maxAttempts?: number;
  /** BullMQ delay（毫秒）；用于 extract_evidence_image 等防抖合并 */
  delayMs?: number;
};

export type EnqueueResult = {
  jobId: string;
  skipped: boolean;
};
