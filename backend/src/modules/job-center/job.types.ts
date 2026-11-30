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
  /** reindex catch-up, etc.: downstream item.ready inherits flags to avoid realtime push for historical items */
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
  /** Phase-2 social source first-fetch settlement: CreationBaselineService.settleCatchup */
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

/** Background development title/summary translation (official/subscription warmup; not HTTP read path) */
export type LocalizeDevelopmentsPayload = {
  monitorId: string;
  /** Single target locale; `locales` wins when both set */
  locale?: string;
  /** Multiple target locales (official developments one job); overrides `locale` */
  locales?: string[];
  /** Specific developments; default translates recent items for the monitor */
  developmentIds?: string[];
  recentLimit?: number;
  /**
   * Fingerprint of one development body (title+summary). Written to dedupeKey so body rewrites
   * do not match stale job dedupe and skip re-translation.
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
  /** BullMQ delay (ms); debounce merge for extract_evidence_image, etc. */
  delayMs?: number;
};

export type EnqueueResult = {
  jobId: string;
  skipped: boolean;
};
