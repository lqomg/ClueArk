import type { MonitorTopicScope } from './topic-scope';
export type { MonitorTopicScope } from './topic-scope';

export type SourceKind = 'rss' | 'social' | 'web';
/** Creation pipeline internal state (cold start); user-facing UI uses createStatus / sourceCoverageStatus */
export type MonitorSourceCoverageStatus = 'ready' | 'weak' | 'no_sources';
/**
 * User-facing hint codes during creation (not errors). Added on backend; older API versions may omit; ignore unknown codes.
 * topic_may_be_narrow = no related coverage in the corpus recently.
 * coverage_weak = weak source coverage (no qualifying primary sources or idle churn).
 */
export type MonitorCreateHint = 'topic_may_be_narrow' | 'coverage_weak';

export type SocialContentRole =
  | 'authored_text'
  | 'authored_with_link'
  | 'shared_link'
  | 'quote'
  | 'repost'
  | 'reply'
  | 'media_only'
  | 'unknown';

export interface FeedItemSocialLinkPreview {
  url: string;
  title: string;
  description: string;
  providerName: string;
}

export interface FeedItemSocialMeta {
  platform: string;
  postId: string;
  postType: 'original' | 'repost' | 'quote' | 'reply' | 'unknown';
  authorScreenName: string;
  referencedAuthorScreenName: string;
  hasMedia: boolean;
  expandedUrls: string[];
  quality: 'normal' | 'link_only' | 'media_only' | 'too_short' | 'repost_only';
  semanticEligible: boolean;
  sourceFeedEligible: boolean;
  skipReason: string;
  authoredText: string;
  quotedText: string;
  linkPreviews: FeedItemSocialLinkPreview[];
  contentRole: SocialContentRole;
}

/** Ingested feed item (monitor timeline, judgment evidence, etc.) */
export interface FeedItem {
  id: string;
  sourceId: string;
  sourceDisplayName: string;
  /** Public source avatar URL (null when R2 is not configured) */
  sourceAvatarUrl?: string | null;
  /** Linked development (populated on read path from Alert) */
  developmentId?: string | null;
  title: string;
  link: string;
  summary: string;
  /** Evidence image display URL (R2 preferred, else original link) */
  imageUrl?: string;
  publishedAt: string;
  /** instant=clock time; day=calendar date only */
  timePrecision?: 'instant' | 'day';
  createdAt: string;
  updatedAt: string;
  /** Similar article cluster; null when not merged */
  clusterId?: string | null;
  clusterItemCount?: number;
  clusterSourceCount?: number;
  /** Monitor timeline: semantic relevance (0–1) */
  relevanceScore?: number;
  social?: FeedItemSocialMeta | null;
}

/** User monitor topic */
export type PublicMonitorCategory =
  | 'person'
  | 'company'
  | 'policy'
  | 'technology'
  | 'business'
  | 'event'
  | 'other';

export type MonitorBoundSourceKind = 'rss' | 'social' | 'web';

export interface MonitorBoundSourceChip {
  id: string;
  displayName: string;
  kind: MonitorBoundSourceKind;
  openUrl: string;
  avatarUrl: string | null;
  description?: string;
}

export interface PatrolPulse {
  lastPatrolAt: string | null;
  sourceCount: number;
  dropCount: number;
  reviewedCount: number;
  showFilterLine: boolean;
}

export interface HomeFeedDutyReport {
  lastPatrolAt: string | null;
  monitorCount: number;
  sourceCount: number;
  dropCount: number;
  reviewedCount: number;
  showFilterLine: boolean;
}

export interface Monitor {
  id: string;
  title: string;
  description: string;
  /** Short user intent entered at creation */
  topicPrompt: string;
  topicScope: MonitorTopicScope;
  keywords: string[];
  entities: string[];
  sourceIds: string[];
  /** Populated on topic detail read path; not on list APIs */
  boundSources?: MonitorBoundSourceChip[];
  /** Timeline filter threshold (0–1); default 0.45 on create */
  minCosine: number;
  /** Monitor final review (judge) settings */
  judge: MonitorJudgeSettings;
  /** Default snapshot of judge prompt at creation */
  criteriaPromptDefault?: string;
  /** Product type slug */
  monitorType?: string;
  createdAt: string;
  updatedAt: string;
  /** Topic detail: patrol pulse (sources ∪ gates) */
  patrolPulse?: PatrolPulse;
  productStatus?:
    | 'clarifying'
    | 'researching'
    | 'first_issue_ready'
    | 'watch_pending'
    | 'watching'
    | 'refreshing'
    | 'insufficient_evidence'
    | 'failed';
  createStatus?: 'processing' | 'ready' | 'failed';
  createStep?: MonitorCreateStepId;
  /** Cold-start baseline delivery: pending | ready | empty | limited */
  baselineStatus?: MonitorBaselineStatus;
  /** Creation-phase hint codes; undefined when older backend omits */
  createHints?: MonitorCreateHint[];
  /** Official shared monitor (read-only; subscribe/unsubscribe/mute) */
  isOfficial?: boolean;
  /** Whether current viewer owns the topic (false for guests/non-owners) */
  isOwner?: boolean;
  publicCategory?: PublicMonitorCategory;
  pausedAt?: string | null;
  /** Current user subscription time (when subscribed to official monitor) */
  subscribedAt?: string | null;
  /** Whether subscription push is muted */
  subscriptionMuted?: boolean | null;
  /** Self-created: instant email on developments (Pro) */
  emailOnDevelopmentUpdate?: boolean;
  /** Official subscription: system push on development updates */
  subscriptionPushOnDevelopmentUpdate?: boolean | null;
  /** Official subscription: instant email on developments (Pro) */
  subscriptionEmailOnDevelopmentUpdate?: boolean | null;
  /** Track mode: state change / activity / threshold */
  trackMode?: 'state_change' | 'activity' | 'threshold';
  /** Notification policy */
  notifyPolicy?: MonitorNotifyPolicy;
  /** Public topic cover URL generated by Heng */
  coverImageUrl?: string;
}

export type MonitorNotifyPolicy = 'all' | 'important' | 'off';

/** Per-monitor Alert / LLM gate (aligned with backend MonitorJudgeSettings) */
export type MonitorJudgeSettings = {
  quoteMaxLength: number;
  criteriaPrompt: string;
};

/** Lightweight aggregate metrics embedded in each GET /monitors item */
export interface MonitorListMetrics {
  heatIndex: number | null;
  newLast24h: number;
  lastActivityAt: string | null;
  trend: { date: string; count: number }[];
}

/** GET /monitors?includePreview=1 topic card summary (not full development or alert document). */
export interface MonitorListDevelopmentPreview {
  id: string;
  title: string;
  summary: string;
  lastMeaningfulAt: string | null;
  timelineAt: string;
  occurredAt: string;
  createdAt: string | null;
  primarySourceDisplayName?: string;
  primarySourceAvatarUrl?: string | null;
  sourcePreviews?: Array<{
    sourceId: string;
    displayName: string;
    avatarUrl: string | null;
  }>;
}

export interface MonitorListPreview {
  development: MonitorListDevelopmentPreview | null;
  alertQuote: string | null;
}

/** GET /monitors item: topic entity + list metrics (metrics null when not ready). */
export interface MonitorWithListMetrics extends Monitor {
  createStatus?: 'processing' | 'ready' | 'failed';
  createStep?: MonitorCreateStepId;
  baselineStatus?: MonitorBaselineStatus;
  metrics: MonitorListMetrics | null;
  preview?: MonitorListPreview;
}

/** Recent development summary on GET /monitors/official catalog item */
export interface OfficialCatalogRecentDevelopment {
  id: string;
  title: string;
  /** Primary timeline timestamp (UTC ISO) */
  timelineAt?: string | null;
  timePrecision?: 'instant' | 'day';
}

/** GET /monitors/official catalog item */
export interface OfficialCatalogItem {
  id: string;
  title: string;
  description: string;
  topicPrompt: string;
  subscribed: boolean;
  subscribedAt: string | null;
  subscriptionMuted: boolean | null;
  sourceCount: number;
  createStatus: string;
  heatIndex: number | null;
  newLast24h: number;
  lastActivityAt: string | null;
  publicCategory: PublicMonitorCategory;
  coverImageUrl: string;
  recentDevelopments?: OfficialCatalogRecentDevelopment[];
}

export type MonitorCreateStepId =
  | 'understand'
  | 'describe'
  | 'sources'
  | 'embedding'
  | 'saving'
  | 'backfill'
  | 'bootstrap'
  | 'done';

export type MonitorBaselineStatus = 'pending' | 'catching_up' | 'ready' | 'empty' | 'limited';

export interface MonitorCreateStatus {
  monitorId: string;
  createStatus: 'processing' | 'ready' | 'failed';
  createStep: MonitorCreateStepId;
  createError: string | null;
  /** Pipeline internal state */
  sourceCoverageStatus?: MonitorSourceCoverageStatus;
  baselineStatus?: MonitorBaselineStatus;
  createHints?: MonitorCreateHint[];
  productStatus?: Monitor['productStatus'];
}

export interface CreateMonitorResponse extends Monitor {
  createStatus?: 'processing' | 'ready' | 'failed';
  createStep?: MonitorCreateStepId;
  baselineStatus?: MonitorBaselineStatus;
  sourceCoverageStatus?: MonitorSourceCoverageStatus;
  createHints?: MonitorCreateHint[];
}

export type NotificationKind = 'alert';

/** New development card / text update on existing card; legacy data defaults to created */
export type DevelopmentEvent = 'created' | 'updated';

export type AlertReasonCode =
  | 'primary_authored'
  | 'event_signal'
  | 'keyword_hit'
  | 'company_primary'
  | 'bootstrap_backfill'
  | 'llm_wake';

export interface NotificationItem {
  id: string;
  monitorId: string;
  monitorTitle: string;
  alertId: string;
  title: string;
  body: string;
  feedItemId: string | null;
  link: string;
  readAt: string | null;
  createdAt: string | null;
  alertLabel?: string;
  notificationKind?: NotificationKind;
  developmentEvent?: DevelopmentEvent | null;
  noveltyScore?: number;
  confidence?: number;
  /** Source display name that triggered the alert */
  sourceDisplayName?: string;
  sourceId?: string | null;
  sourceAvatarUrl?: string | null;
  /** Linked development (read path from Alert; null if none) */
  developmentId?: string | null;
  authorScreenName?: string;
  /** Audit field; do not use for urgency routing */
  reasonCode?: AlertReasonCode | null;
  urgencyScore?: number | null;
  urgencyVersion?: string | null;
  urgencyBreakdown?: {
    eventImpact: number;
    sourceAuthority: number;
    semanticRelevance: number;
    timeliness: number;
    directSignal: number;
  } | null;
}

export type DevelopmentType =
  | 'update'
  | 'new_fact'
  | 'escalation'
  | 'official_statement'
  | 'correction'
  | 'contradiction'
  | 'milestone'
  | 'trend'
  | 'policy_change'
  | 'market_move'
  | 'regulatory'
  | 'technical_breakthrough'
  | 'community_reaction'
  | 'background'
  | 'duplicate';

export type DevelopmentSeverity = 'low' | 'medium' | 'high' | 'critical';
export type DevelopmentLifecycleStage = 'anticipatory' | 'outcome' | 'steady';

export interface DevelopmentStateDelta {
  addedFacts: string[];
  changedFacts: string[];
  openQuestions: string[];
  watchNext: string[];
}

export interface DevelopmentEventIdentity {
  subject: string;
  product: string;
  version: string;
  eventType: string;
  eventStage: string;
  eventKey: string;
  confidence: number;
}

export interface MonitorDevelopment {
  id: string;
  monitorId: string;
  title: string;
  summary: string;
  rationale?: string;
  whyItMatters?: string;
  watchNext?: string;
  structuredFact?: Record<string, unknown> | null;
  type: DevelopmentType;
  severity: DevelopmentSeverity;
  noveltyScore: number;
  confidence: number;
  evidenceItemIds: string[];
  clusterIds: string[];
  primaryEvidenceItemId: string | null;
  /** Primary evidence source display name (batch-filled on read path) */
  primarySourceDisplayName?: string;
  /** Primary evidence source avatar URL (batch-filled on read path) */
  primarySourceAvatarUrl?: string | null;
  /** Primary evidence title and original link (batch-filled on read path) */
  primaryEvidence?: {
    feedItemId: string;
    title: string;
    link: string;
  } | null;
  /** Evidence images (primary evidence first, max 3) */
  evidenceImages?: Array<{
    feedItemId: string;
    url: string;
  }>;
  /** Deduplicated sources in evidence (primary source first) */
  sourcePreviews?: Array<{
    sourceId: string;
    displayName: string;
    avatarUrl: string | null;
  }>;
  /** Linked wake alerts (notification deep-link highlight) */
  alertIds?: string[];
  shouldNotify: boolean;
  suppressReason: string;
  stateDelta: DevelopmentStateDelta;
  occurredAt: string;
  timelineAt?: string;
  /** instant=clock time; day=calendar date only (do not show fake HH:mm) */
  timePrecision?: 'instant' | 'day';
  /** Timestamp of last substantive draft; may be missing on legacy cards */
  lastMeaningfulAt?: string | null;
  /** Substantive update beats; may be missing on legacy cards */
  updates?: Array<{
    at: string;
    feedItemId: string | null;
    title: string;
  }>;
  lifecycleStage?: DevelopmentLifecycleStage;
  eventIdentity?: DevelopmentEventIdentity | null;
  locale: string;
  createdAt: string | null;
}

export interface PaginatedDevelopments {
  items: MonitorDevelopment[];
  total: number;
  page: number;
  pageSize: number;
}

export interface HomeFeedSourcePreview {
  sourceId: string;
  displayName: string;
  avatarUrl: string | null;
}

export type HomeFeedStreamTab = 'subscribed' | 'recommended';
export type HomeFeedTab = 'briefing' | HomeFeedStreamTab;

export type MorningBriefingBadge = 'important' | 'high' | null;

export interface MorningBriefingPulse {
  developmentId: string;
  monitorId: string;
  timelineAt: string;
  severity: DevelopmentSeverity;
  colorIndex: number;
}

export interface MorningBriefingDevelopment {
  id: string;
  title: string;
  summary: string;
  timelineAt: string;
  evidenceCount: number;
  severity: DevelopmentSeverity;
}

export interface MorningBriefingTopic {
  monitorId: string;
  title: string;
  colorIndex: number;
  statusLine: string;
  badge: MorningBriefingBadge;
  developmentCount: number;
  developments: MorningBriefingDevelopment[];
}

export interface MorningBriefingQuietTopic {
  monitorId: string;
  title: string;
}

export interface MorningBriefingStats {
  pulseCount: number;
  activeMonitorCount: number;
  quietMonitorCount: number;
  importantCount: number;
  highCount: number;
}

export interface MorningBriefingResponse {
  generatedAt: string;
  /** Hours elapsed in local calendar day */
  recentHours: number;
  windowKind?: 'local_day';
  timeZone?: string;
  /** User local midnight as UTC ISO */
  windowStart?: string;
  overview: string;
  stats: MorningBriefingStats;
  pulses: MorningBriefingPulse[];
  topics: MorningBriefingTopic[];
  quietTopics: MorningBriefingQuietTopic[];
  readableMonitorCount: number;
}

export interface HomeFeedItem {
  id: string;
  monitorId: string;
  monitorTitle: string;
  topicCoverImageUrl: string | null;
  title: string;
  summary: string;
  whyItMatters?: string;
  watchNext?: string;
  structuredFact?: Record<string, unknown> | null;
  type: DevelopmentType;
  severity: DevelopmentSeverity;
  occurredAt: string;
  timelineAt: string;
  lastMeaningfulAt?: string | null;
  timePrecision?: 'instant' | 'day';
  evidenceCount: number;
  sourceCount: number;
  unread?: boolean;
  /** Recommended tab: subscribed to that official topic; always true on Subscribed tab */
  subscribed: boolean;
  primarySourceDisplayName?: string;
  primarySourceAvatarUrl?: string | null;
  primaryEvidence?: {
    feedItemId: string;
    title: string;
    link: string;
  } | null;
  evidenceImages?: Array<{
    feedItemId: string;
    url: string;
  }>;
  evidenceItemIds?: string[];
  lifecycleStage?: DevelopmentLifecycleStage;
  sourcePreviews: HomeFeedSourcePreview[];
}

export interface HomeFeedResponse {
  generatedAt: string;
  recentHours: number;
  tab: HomeFeedStreamTab;
  items: HomeFeedItem[];
  unreadCount: number;
  readableMonitorCount: number;
  dutyReport: HomeFeedDutyReport | null;
  nextCursor: string | null;
  hasMore: boolean;
}
