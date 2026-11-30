import type { UserRole, SocialPlatform } from '@/shared/constants';

export type MonitorSourceRole = 'reference_source' | 'primary_subject_feed' | 'noisy_context_source';

export type MonitorFeedStrictness = 'filtered' | 'all';

export interface MonitorTopicScope {
  focus: string[];
  exclude: string[];
  notes: string;
}

export interface MonitorSourceBinding {
  sourceId: string;
  role: MonitorSourceRole;
  feedStrictness?: MonitorFeedStrictness;
}

export interface AdminUser {
  id: string;
  email: string;
  phone?: string;
  username: string;
  role: UserRole;
  isActive: boolean;
  timeZone?: string;
  locale?: string;
  hasGoogle?: boolean;
  hasPhone?: boolean;
  hasPassword?: boolean;
  monitorCount?: number;
  deviceCount?: number;
  /** Last authenticated access to the product API (UTC ISO) */
  lastSeenAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export type AdminDevicePushHealth =
  | 'ok'
  | 'muted'
  | 'token_invalid'
  | 'disabled'
  | 'no_token';

export interface AdminUserDevice {
  id: string;
  deviceId: string;
  platform: string;
  channel: string;
  enabled: boolean;
  notificationEnabled: boolean;
  appVersion: string;
  osVersion: string;
  hasToken: boolean;
  tokenLast4: string | null;
  lastPushError: string;
  tokenInvalidAt: string | null;
  pushHealth: AdminDevicePushHealth;
  lastSeenAt: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminUserDetail extends AdminUser {
  devices: AdminUserDevice[];
}

export interface AdminUserListResponse {
  items: AdminUser[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminMonitorOwner {
  id: string;
  email: string;
  username: string;
}

export interface AdminMonitorListItem {
  id: string;
  title: string;
  topicPrompt: string;
  userId: string;
  owner: AdminMonitorOwner;
  sourceCount: number;
  sourceCoverageStatus?: 'ready' | 'weak' | 'no_sources';
  createStatus: string;
  baselineStatus?: string;
  isOfficial?: boolean;
  pausedAt?: string | null;
  subscriberCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface OfficialMonitorAdminItem {
  id: string;
  title: string;
  description: string;
  topicPrompt: string;
  titleI18n: Record<string, string>;
  descriptionI18n: Record<string, string>;
  isOfficial: boolean;
  pausedAt: string | null;
  createStatus: string;
  createStep: string;
  sourceCount: number;
  subscriberCount: number;
  displayOrder: number;
  publicCategory?: string;
  coverImageUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminMonitorDetail extends AdminMonitorListItem {
  description: string;
  keywords: string[];
  entities: string[];
  sourceIds: string[];
  sourceBindings: MonitorSourceBinding[];
  minCosine: number;
  topicScope: MonitorTopicScope;
}

export interface AdminMonitorTuningProfile {
  monitorId: string;
  version: number;
  extraEntities: string[];
  extraKeywords: string[];
  vectorAddendum: string;
  updatedBy: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface AdminMonitorActionJobResponse {
  jobId: string;
  skipped: boolean;
}

export interface AdminMonitorPipelineCounts {
  total: number;
  embedded: number;
  matched: number;
  failed: number;
  pending: number;
}

export interface AdminMonitorSourceDiagnostic {
  id: string;
  displayName: string;
  kind: string;
  enabled: boolean;
  stale: boolean;
  hasRecentError: boolean;
  lastPolledAt: string | null;
  nextPollAt: string | null;
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
  lastError: string;
}

export interface AdminMonitorJobDiagnostic {
  id: string;
  type: string;
  status: string;
  queue: string;
  trigger: string;
  sourceId: string | null;
  monitorId: string | null;
  feedItemId: string | null;
  attempts: number;
  maxAttempts: number;
  errorMessage: string;
  createdAt: string | null;
  scheduledAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  durationMs: number | null;
}

export interface AdminMonitorLlmDiagnostic {
  id: string;
  task: string;
  status: string;
  invocationContext: string;
  jobId: string | null;
  feedItemId: string | null;
  providerSlug: string;
  model: string;
  latencyMs: number;
  errorMessage: string;
  createdAt: string | null;
}

export interface AdminMonitorOpsOverview {
  monitorId: string;
  owner: AdminMonitorOwner;
  intelligence: {
    status: string;
    computedAt: string | null;
    recentHours: number | null;
    heatIndex: number | null;
    metrics: {
      newLast24h: number;
      totalInWindow: number;
      boundSourceCount: number;
      lastActivityAt: string | null;
    };
    trend: Array<{ date: string; count: number }>;
    chartKeywords: Array<{ name: string; count: number }>;
  };
  alerts: {
    total: number;
    items: AdminMonitorOpsAlertItem[];
  };
  notifications: {
    total: number;
    unread: number;
    items: Array<{
      id: string;
      alertId: string | null;
      title: string;
      body: string;
      readAt: string | null;
      createdAt: string | null;
    }>;
  };
  diagnostics: {
    windowHours: number;
    since: string;
    generatedAt: string;
    health: {
      level: 'ok' | 'warning' | 'critical';
      reasons: string[];
    };
    pipeline: {
      feedItems24h: AdminMonitorPipelineCounts;
      feedItems168h: AdminMonitorPipelineCounts;
      alerts24h: number;
      alerts168h: number;
      notifications24h: number;
      notifications168h: number;
    };
    sources: {
      total: number;
      enabled: number;
      disabled: number;
      stale: number;
      errored: number;
      items: AdminMonitorSourceDiagnostic[];
    };
    jobs: {
      total24h: number;
      failed24h: number;
      activeOrQueued: number;
      statusCounts: Record<string, number>;
      items: AdminMonitorJobDiagnostic[];
    };
    llm: {
      total24h: number;
      failed24h: number;
      statusCounts: Record<string, number>;
      latestFailure: AdminMonitorLlmDiagnostic | null;
      items: AdminMonitorLlmDiagnostic[];
    };
  };
}

export interface AdminMonitorListResponse {
  items: AdminMonitorListItem[];
  total: number;
  page: number;
  pageSize: number;
}

export type { PlatformSettings, SystemSettingsView } from './platform-settings';

export interface SourceProfile {
  summary: string;
  coverage: string;
  exclusions: string;
  tags: string[];
  geoMarkets: string[];
  verticals: string[];
  industries: string[];
  languages: string[];
  contentTypes: string[];
  topics: string[];
  updateCadence: string;
  audience: string;
  sourceRole: string;
  confidence?: string;
  updatedAt?: string | null;
}

export interface AdminSourceListResponse {
  items: AdminSource[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminSource {
  id: string;
  kind: string;
  displayName: string;
  fingerprint?: string;
  openUrl?: string;
  /** R2 object key (canonical field sent to the backend) */
  avatarKey?: string | null;
  /** Public URL composed by the backend (display only) */
  avatarUrl?: string | null;
  enabled: boolean;
  /** Count of non-deleted monitor bindings; 0 = unbound (slow poll when enabled) */
  monitoredByCount?: number;
  sortOrder?: number;
  note?: string;
  expandOrigin?: {
    monitorId: string;
    expandJobId?: string | null;
    requestedAt?: string | null;
  } | null;
  config?: Record<string, unknown>;
  crawl?: {
    lastSuccessAt?: string | null;
    lastErrorAt?: string | null;
    lastError?: string;
    cursor?: string | null;
    contentHash?: string;
  };
  sourceProfile?: SourceProfile;
  pollIntervalSec?: number;
  lastPolledAt?: string | null;
  nextPollAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminFeedItemRow {
  id: string;
  sourceId: string;
  sourceDisplayName: string;
  title: string;
  link: string;
  summary: string;
  publishedAt: string;
  createdAt?: string;
  updatedAt?: string;
  pipelineStatus: string | null;
  clusterId: string | null;
  social?: Record<string, unknown> | null;
}

export interface AdminFeedItemDetail extends AdminFeedItemRow {
  itemKey: string;
  guid: string;
  embeddedAt: string | null;
}

export interface AdminFeedItemListResponse {
  items: AdminFeedItemRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminJobRow {
  id: string;
  type: string;
  status: string;
  queue?: string;
  trigger?: string;
  dedupeKey?: string | null;
  parentJobId?: string | null;
  sourceId?: string | null;
  sourceName?: string | null;
  sourceKind?: string | null;
  monitorId?: string | null;
  monitorTitle?: string | null;
  feedItemId?: string | null;
  priority?: number;
  attempts?: number;
  maxAttempts?: number;
  resultSummary?: Record<string, unknown> | string | null;
  /** List-only whitelist subset of payload (never full payload). */
  payloadPreview?: Record<string, unknown> | null;
  errorMessage?: string | null;
  workerKind?: string | null;
  scheduledAt?: string | null;
  queuedAt?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  durationMs?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminJobDetail extends AdminJobRow {
  payload?: unknown;
  bullJobId?: string | null;
}

export interface AdminJobListResponse {
  items: AdminJobRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminJobStatsResponse {
  windowHours: number;
  since: string;
  buckets: Array<{ _id: { type: string; status: string }; count: number }>;
}

export type AlertReasonCode =
  | 'primary_authored'
  | 'event_signal'
  | 'keyword_hit'
  | 'company_primary'
  | 'bootstrap_backfill';

export interface AdminMonitorOpsAlertItem {
  id: string;
  quote: string;
  translatedQuote: string;
  quoteLocale: string;
  reasonCode: AlertReasonCode | string;
  sourceDisplayName: string;
  authorScreenName: string;
  notified: boolean;
  suppressReason: string;
  notificationMode: string;
  feedItemId: string;
  sourceId: string;
  clusterId: string | null;
  publishedAt: string | null;
  createdAt: string | null;
}

export interface AdminAlertNotificationRow {
  id: string;
  userId: string;
  monitorId: string;
  monitorTitle: string;
  alertId: string | null;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string | null;
}

export interface AdminAlertNotificationListResponse {
  windowHours: number;
  since: string;
  items: AdminAlertNotificationRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminJobReplayPushResponse {
  jobId: string;
  skipped: boolean;
  sourceJobId?: string;
}

/** POST /admin/feed-items/reindex-embeddings */
export interface AdminReindexFeedEmbeddingsResponse {
  jobId: string;
  skipped: boolean;
}

export interface AdminReplayRealtimeResponse {
  notificationId: string;
  userId: string;
  published: boolean;
  reason?: string;
}

export interface AdminLlmCallLogRow {
  id: string;
  task: string;
  status: string;
  invocationContext: string;
  jobId: string | null;
  feedItemId: string | null;
  monitorId: string | null;
  userId: string | null;
  providerSlug: string;
  providerLabel?: string;
  model: string;
  latencyMs: number;
  callIndex: number;
  errorMessage: string;
  requestSystemChars: number;
  requestUserChars: number;
  requestSystemPreview: string;
  requestUserPreview: string;
  rawResponseChars: number;
  rawResponsePreview: string;
  createdAt?: string;
  updatedAt?: string;
}

export type AdminLlmCallLogDetail = AdminLlmCallLogRow;

export interface AdminLlmCallLogListResponse {
  items: AdminLlmCallLogRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface SuggestedSourceProfile {
  summary: string;
  coverage: string;
  exclusions: string;
  tags: string[];
  geoMarkets: string[];
  verticals: string[];
  industries: string[];
  languages: string[];
  contentTypes: string[];
  topics?: string[];
  updateCadence?: string;
  audience?: string;
  sourceRole: string;
}

export interface ResolvedSocialUser {
  platform: SocialPlatform;
  userId: string;
  screenName: string;
  displayName: string;
  /** Set when avatar was persisted to R2; empty if transfer failed or R2 is unset */
  avatarKey?: string | null;
  avatarUrl: string | null;
  profileUrl: string;
  bio: string;
  suggestedSourceProfile?: SuggestedSourceProfile;
}

export interface LoginResponse {
  access_token: string;
  user: AdminUser;
}
