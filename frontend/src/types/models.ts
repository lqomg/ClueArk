import type { MonitorTopicScope } from './topic-scope';
export type { MonitorTopicScope } from './topic-scope';

export type SourceKind = 'rss' | 'social' | 'web';
/** 创建管线内部态（冷启动）；用户展示以 createStatus / sourceCoverageStatus 为准 */
export type MonitorSourceCoverageStatus = 'ready' | 'weak' | 'no_sources';
/**
 * 创建期面向用户的提示码（非错误）。后端新增，老版本接口可能缺省；未知码忽略。
 * topic_may_be_narrow = 库内近期无相关报道。
 * coverage_weak = 信源覆盖偏弱（无合格一手或空转）。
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

/** 采集条目（监控时间线、研判证据等） */
export interface FeedItem {
  id: string;
  sourceId: string;
  sourceDisplayName: string;
  /** 信源头像公开 URL（R2 未配置时为 null） */
  sourceAvatarUrl?: string | null;
  /** 关联进展（读路径从 Alert 补全） */
  developmentId?: string | null;
  title: string;
  link: string;
  summary: string;
  /** 证据配图展示 URL（R2 优先，否则原链） */
  imageUrl?: string;
  publishedAt: string;
  /** instant=有钟点；day=仅日历日 */
  timePrecision?: 'instant' | 'day';
  createdAt: string;
  updatedAt: string;
  /** 相似报道簇；无合并时为 null */
  clusterId?: string | null;
  clusterItemCount?: number;
  clusterSourceCount?: number;
  /** 监控时间线：语义相关度（0～1） */
  relevanceScore?: number;
  social?: FeedItemSocialMeta | null;
}

/** 用户监控话题 */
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
  /** 创建时用户输入的简短意图 */
  topicPrompt: string;
  topicScope: MonitorTopicScope;
  keywords: string[];
  entities: string[];
  sourceIds: string[];
  /** 专题详情读路径补全；列表接口没有 */
  boundSources?: MonitorBoundSourceChip[];
  /** 时间线过滤阈值（0～1），新建默认 0.45 */
  minCosine: number;
  /** 监控终审（judge）配置 */
  judge: MonitorJudgeSettings;
  /** 创建时评判提示词默认快照 */
  criteriaPromptDefault?: string;
  /** 产品类型 slug */
  monitorType?: string;
  createdAt: string;
  updatedAt: string;
  /** 专题详情：巡检脉冲（信源 ∪ 门禁） */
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
  /** 冷启动基线交付：pending | ready | empty | limited */
  baselineStatus?: MonitorBaselineStatus;
  /** 创建期提示码；老后端不返回时为 undefined */
  createHints?: MonitorCreateHint[];
  /** 官方共享监控（只读；可订阅/退订/静音） */
  isOfficial?: boolean;
  /** 当前浏览者是否为专题属主（访客/非属主为 false） */
  isOwner?: boolean;
  publicCategory?: PublicMonitorCategory;
  pausedAt?: string | null;
  /** 当前用户订阅时间（订阅官方监控时返回） */
  subscribedAt?: string | null;
  /** 订阅是否静音推送 */
  subscriptionMuted?: boolean | null;
  /** 自建：是否发即时邮件（Pro） */
  emailOnDevelopmentUpdate?: boolean;
  /** 官方订阅：进展更新时是否系统推送 */
  subscriptionPushOnDevelopmentUpdate?: boolean | null;
  /** 官方订阅：是否发即时邮件（Pro） */
  subscriptionEmailOnDevelopmentUpdate?: boolean | null;
  /** 追踪模式：状态变化 / 活动 / 阈值阈值 */
  trackMode?: 'state_change' | 'activity' | 'threshold';
  /** 提醒策略 */
  notifyPolicy?: MonitorNotifyPolicy;
  /** 衡生成的专题封面公开 URL */
  coverImageUrl?: string;
}

export type MonitorNotifyPolicy = 'all' | 'important' | 'off';

/** 按监控的 Alert / LLM 门禁（与后端 MonitorJudgeSettings 对齐） */
export type MonitorJudgeSettings = {
  quoteMaxLength: number;
  criteriaPrompt: string;
};

/** GET /monitors 每条内嵌的轻量聚合指标 */
export interface MonitorListMetrics {
  heatIndex: number | null;
  newLast24h: number;
  lastActivityAt: string | null;
  trend: { date: string; count: number }[];
}

/** GET /monitors?includePreview=1 的专题卡片摘要（不是完整进展或提醒文档）。 */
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

/** GET /monitors 返回项：专题实体 + 列表指标（未就绪时 metrics 为 null）。 */
export interface MonitorWithListMetrics extends Monitor {
  createStatus?: 'processing' | 'ready' | 'failed';
  createStep?: MonitorCreateStepId;
  baselineStatus?: MonitorBaselineStatus;
  metrics: MonitorListMetrics | null;
  preview?: MonitorListPreview;
}

/** GET /monitors/official 官方目录项上的最近进展摘要 */
export interface OfficialCatalogRecentDevelopment {
  id: string;
  title: string;
  /** 时间线主戳（UTC ISO） */
  timelineAt?: string | null;
  timePrecision?: 'instant' | 'day';
}

/** GET /monitors/official 官方目录项 */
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
  /** 管线内部态 */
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

/** 新开进展卡 / 旧卡文案更新；旧数据缺省按 created */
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
  /** 触发告警的信源展示名 */
  sourceDisplayName?: string;
  sourceId?: string | null;
  sourceAvatarUrl?: string | null;
  /** 关联进展（读路径从 Alert 补全；无则 null） */
  developmentId?: string | null;
  authorScreenName?: string;
  /** 审计字段；勿据此分紧急度 */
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
  /** 主证据所属信源展示名（读路径批量补全） */
  primarySourceDisplayName?: string;
  /** 主证据所属信源头像 URL（读路径批量补全） */
  primarySourceAvatarUrl?: string | null;
  /** 主证据标题与原文链接（读路径批量补全） */
  primaryEvidence?: {
    feedItemId: string;
    title: string;
    link: string;
  } | null;
  /** 证据配图（主证据优先，最多 3） */
  evidenceImages?: Array<{
    feedItemId: string;
    url: string;
  }>;
  /** 证据涉及的去重信源（主信源在前） */
  sourcePreviews?: Array<{
    sourceId: string;
    displayName: string;
    avatarUrl: string | null;
  }>;
  /** 关联的 wake 告警（通知深链高亮用） */
  alertIds?: string[];
  shouldNotify: boolean;
  suppressReason: string;
  stateDelta: DevelopmentStateDelta;
  occurredAt: string;
  timelineAt?: string;
  /** instant=有钟点；day=仅日历日（勿展示假 HH:mm） */
  timePrecision?: 'instant' | 'day';
  /** 最近一次实质成稿瞬时；历史卡可能缺省 */
  lastMeaningfulAt?: string | null;
  /** 实质更新节拍；历史卡可能缺省 */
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
  /** 当地日已流逝小时 */
  recentHours: number;
  windowKind?: 'local_day';
  timeZone?: string;
  /** 用户当地日 00:00 的 UTC ISO */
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
  /** 推荐 Tab：是否已订阅该官方专题；订阅 Tab 恒为 true */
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
