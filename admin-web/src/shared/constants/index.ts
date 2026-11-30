export const USER_ROLE = {
  User: 'user',
  Admin: 'admin',
} as const;

export type UserRole = (typeof USER_ROLE)[keyof typeof USER_ROLE];

/** Aligns with backend/src/modules/job-center/job.types.ts JOB_TYPES */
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

export const JOB_STATUSES = ['pending', 'queued', 'active', 'completed', 'failed', 'cancelled'] as const;

export type JobStatus = (typeof JOB_STATUSES)[number];

/** Aligns with backend ListAdminMonitorsQueryDto createStatus */
export const CREATE_STATUSES = ['processing', 'ready', 'failed'] as const;

export type CreateStatus = (typeof CREATE_STATUSES)[number];

export const SOURCE_KINDS = ['rss', 'social', 'web'] as const;

export const SOCIAL_PLATFORMS = ['x', 'truthsocial'] as const;
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

/**
 * Mirrors backend SourceIngestAdapter.formMeta (SourcesModule registry).
 * When adding a kind adapter, update this list alongside backend adapters/.
 */
export const SOURCE_ADAPTER_FORM_META = [
  {
    kind: 'rss' as const,
    jobType: 'source_poll' as const,
    requiresExternalConfig: false,
  },
  {
    kind: 'web' as const,
    jobType: 'source_poll' as const,
    requiresExternalConfig: false,
  },
  {
    kind: 'social' as const,
    jobType: 'crawl_social' as const,
    requiresExternalConfig: true,
  },
] as const;
