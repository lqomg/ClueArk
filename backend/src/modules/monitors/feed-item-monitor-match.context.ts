import {
  MONITOR_SOURCE_ROLE,
  bindingFeedStrictnessForSource,
  normalizeMonitorSourceBindings,
  type MonitorFeedStrictness,
  type MonitorSourceRole,
} from './monitor-source-role';

export const FEED_ITEM_MATCH_KIND = {
  Semantic: 'semantic',
  PrimarySubjectFeed: 'primary_subject_feed',
  BoundSource: 'bound_source',
} as const;

export type FeedItemMatchKind = (typeof FEED_ITEM_MATCH_KIND)[keyof typeof FEED_ITEM_MATCH_KIND];

export const FEED_ITEM_MATCH_KINDS = [
  FEED_ITEM_MATCH_KIND.Semantic,
  FEED_ITEM_MATCH_KIND.PrimarySubjectFeed,
  FEED_ITEM_MATCH_KIND.BoundSource,
] as const satisfies readonly FeedItemMatchKind[];

export type RelevanceScoreKind = 'cosine' | 'subject_binding';

/** Development candidate admission action (intel gate; not part of item.ready). */
export type DevelopmentAdmissionAction = 'judge' | 'triage' | 'contextual_only' | 'skip';

export type FeedItemMonitorMatchContext = {
  matchKind: FeedItemMatchKind;
  sourceRole: MonitorSourceRole;
  relevanceScore: number;
  relevanceScoreKind: RelevanceScoreKind;
  admission?: DevelopmentAdmissionAction;
  sourceDisplayName?: string;
  authorScreenName?: string;
  postType?: string;
  feedStrictness?: MonitorFeedStrictness;
};

export type FeedItemMonitorMatchContextPayload = {
  matchKind: FeedItemMatchKind;
  sourceRole: MonitorSourceRole;
  relevanceScore: number;
  relevanceScoreKind: RelevanceScoreKind;
  admission?: DevelopmentAdmissionAction;
  sourceDisplayName?: string;
  authorScreenName?: string;
  postType?: string;
  feedStrictness?: MonitorFeedStrictness;
};

export function sourceRoleForMonitorSource(
  bindings: unknown,
  fallbackSourceIds: unknown[],
  sourceId: string,
): MonitorSourceRole {
  const normalized = normalizeMonitorSourceBindings(bindings, fallbackSourceIds);
  const row = normalized.find((binding) => binding.sourceId === sourceId);
  return row?.role ?? MONITOR_SOURCE_ROLE.Reference;
}

function readSourceDisplayName(doc: Record<string, unknown>): string {
  const sid = doc.sourceId;
  if (sid && typeof sid === 'object' && 'displayName' in sid) {
    return String((sid as { displayName?: string }).displayName ?? '').trim();
  }
  return '';
}

function readSocialMeta(doc: Record<string, unknown>): {
  authorScreenName: string;
  postType: string;
} {
  const social = doc.social as
    | { authorScreenName?: string; postType?: string }
    | null
    | undefined;
  return {
    authorScreenName: String(social?.authorScreenName ?? '').trim(),
    postType: String(social?.postType ?? '').trim(),
  };
}

export function inferMatchKind(
  sourceRole: MonitorSourceRole,
  relevanceScore: number,
  explicit?: FeedItemMatchKind,
): FeedItemMatchKind {
  if (explicit) return explicit;
  if (
    sourceRole === MONITOR_SOURCE_ROLE.PrimarySubjectFeed &&
    relevanceScore >= 1
  ) {
    return FEED_ITEM_MATCH_KIND.PrimarySubjectFeed;
  }
  return FEED_ITEM_MATCH_KIND.Semantic;
}

export function relevanceScoreKindForMatch(matchKind: FeedItemMatchKind): RelevanceScoreKind {
  return matchKind === FEED_ITEM_MATCH_KIND.PrimarySubjectFeed
    ? 'subject_binding'
    : 'cosine';
}

export function buildFeedItemMonitorMatchContext(params: {
  bindings: unknown;
  fallbackSourceIds: unknown[];
  sourceId: string;
  feedItem?: Record<string, unknown>;
  relevanceScore: number;
  matchKind?: FeedItemMatchKind;
  admission?: DevelopmentAdmissionAction;
  sourceDisplayName?: string;
  authorScreenName?: string;
  postType?: string;
}): FeedItemMonitorMatchContext {
  const sourceId = String(params.sourceId ?? '').trim();
  const sourceRole = sourceRoleForMonitorSource(
    params.bindings,
    params.fallbackSourceIds,
    sourceId,
  );
  const matchKind = inferMatchKind(sourceRole, params.relevanceScore, params.matchKind);
  const social = params.feedItem ? readSocialMeta(params.feedItem) : { authorScreenName: '', postType: '' };
  const sourceDisplayName =
    (params.sourceDisplayName ?? '').trim() ||
    (params.feedItem ? readSourceDisplayName(params.feedItem) : '');
  const authorScreenName = (params.authorScreenName ?? '').trim() || social.authorScreenName;
  const postType = (params.postType ?? '').trim() || social.postType;

  const feedStrictness =
    sourceRole === MONITOR_SOURCE_ROLE.PrimarySubjectFeed
      ? bindingFeedStrictnessForSource(params.bindings, params.fallbackSourceIds, sourceId)
      : undefined;

  const ctx: FeedItemMonitorMatchContext = {
    matchKind,
    sourceRole,
    relevanceScore: params.relevanceScore,
    relevanceScoreKind: relevanceScoreKindForMatch(matchKind),
  };
  if (params.admission) ctx.admission = params.admission;
  if (sourceDisplayName) ctx.sourceDisplayName = sourceDisplayName;
  if (authorScreenName) ctx.authorScreenName = authorScreenName;
  if (postType) ctx.postType = postType;
  if (feedStrictness) ctx.feedStrictness = feedStrictness;
  return ctx;
}

export function toMatchContextPayload(
  ctx: FeedItemMonitorMatchContext,
): FeedItemMonitorMatchContextPayload {
  const out: FeedItemMonitorMatchContextPayload = {
    matchKind: ctx.matchKind,
    sourceRole: ctx.sourceRole,
    relevanceScore: ctx.relevanceScore,
    relevanceScoreKind: ctx.relevanceScoreKind,
  };
  if (ctx.admission) out.admission = ctx.admission;
  if (ctx.sourceDisplayName) out.sourceDisplayName = ctx.sourceDisplayName;
  if (ctx.authorScreenName) out.authorScreenName = ctx.authorScreenName;
  if (ctx.postType) out.postType = ctx.postType;
  if (ctx.feedStrictness) out.feedStrictness = ctx.feedStrictness;
  return out;
}

/** matchContext field in LLM user JSON */
export function toLlmMatchContextPayload(
  ctx: FeedItemMonitorMatchContext | FeedItemMonitorMatchContextPayload,
): Record<string, unknown> {
  const out: Record<string, unknown> = {
    matchKind: ctx.matchKind,
    sourceRole: ctx.sourceRole,
    relevanceScore: ctx.relevanceScore,
    relevanceScoreKind: ctx.relevanceScoreKind,
  };
  if (ctx.admission) out.admission = ctx.admission;
  if (ctx.sourceDisplayName) out.sourceDisplayName = ctx.sourceDisplayName;
  if (ctx.authorScreenName) out.authorScreenName = ctx.authorScreenName;
  if (ctx.postType) out.postType = ctx.postType;
  if (ctx.feedStrictness) out.feedStrictness = ctx.feedStrictness;
  return out;
}

export function monitorSourceBindingsForLlm(
  bindings: unknown,
  fallbackSourceIds: unknown[],
): { sourceId: string; role: MonitorSourceRole; feedStrictness: MonitorFeedStrictness }[] {
  return normalizeMonitorSourceBindings(bindings, fallbackSourceIds).map((binding) => ({
    sourceId: binding.sourceId,
    role: binding.role,
    feedStrictness: binding.feedStrictness,
  }));
}
