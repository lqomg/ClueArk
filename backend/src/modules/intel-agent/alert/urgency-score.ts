import { MONITOR_SOURCE_ROLE } from '../../monitors/monitor-source-role';
import { normalizeMinCosine } from '../../monitors/monitor-match.util';

export const URGENCY_SCORE_VERSION = 'v4';

export type UrgencyDisplayTier = 'high' | 'medium' | 'low';

/** Write urgencyScore aligned with client ≥0.75 high / ≥0.45 mid. */
export const URGENCY_TIER_SCORE: Record<UrgencyDisplayTier, number> = {
  high: 0.85,
  medium: 0.6,
  low: 0.35,
};

export type UrgencyImportance = 'critical' | 'high' | 'medium';
export type UrgencyMergeMode = 'upsert_text' | 'evidence_only';

export type UrgencyScoreInputs = {
  semanticScore: number | null;
  minCosine: number;
  sourceRole: string;
  admissionReasons: readonly string[];
  /** authorDevelopment.importance; default neutral tier */
  importance: UrgencyImportance | null;
  /** authorDevelopment.mergeMode; evidence_only down-weights eventImpact */
  mergeMode: UrgencyMergeMode | null;
  llmFailed: boolean;
  notificationMode: 'realtime' | 'historical_backfill';
  /** Whether a new development card was created; default treat as merge */
  created?: boolean;
  /** On merge, whether development copy changed; evidence_only is false */
  textChanged?: boolean;
};

export type UrgencyScoreBreakdown = {
  eventImpact: number;
  sourceAuthority: number;
  semanticRelevance: number;
  timeliness: number;
  directSignal: number;
};

export type UrgencyScoreResult = {
  score: number;
  version: string;
  breakdown: UrgencyScoreBreakdown;
};

const W_EVENT = 0.4;
const W_SOURCE = 0.25;
const W_SEMANTIC = 0.2;
const W_TIME = 0.1;
const W_DIRECT = 0.05;

/**
 * importance → eventImpact (written to breakdown only for ops analysis).
 * From v4 onward display tier comes from resolveUrgencyDisplayTier, not weighted-sum high/mid/low cuts.
 */
const IMPORTANCE_EVENT_IMPACT: Record<UrgencyImportance, number> = {
  critical: 0.95,
  high: 0.85,
  medium: 0.5,
};

const MISSING_IMPORTANCE_IMPACT = 0.45;
const LLM_FAILED_IMPACT = 0.35;
/** eventImpact coefficient when appending evidence only with no new copy */
const EVIDENCE_ONLY_DAMPEN = 0.85;

export function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  if (n <= 0) return 0;
  if (n >= 1) return 1;
  return n;
}

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}

function semanticRelevance(semanticScore: number | null, minCosineRaw: number): number {
  if (semanticScore == null || !Number.isFinite(semanticScore)) {
    return 0.5;
  }
  const minCosine = normalizeMinCosine(minCosineRaw);
  const denom = 1 - minCosine;
  if (denom <= 1e-9) {
    return clamp01(semanticScore >= minCosine ? 1 : 0);
  }
  return clamp01((semanticScore - minCosine) / denom);
}

function sourceAuthority(sourceRole: string): number {
  switch (sourceRole) {
    case MONITOR_SOURCE_ROLE.PrimarySubjectFeed:
      return 1;
    case MONITOR_SOURCE_ROLE.Reference:
      return 0.65;
    case MONITOR_SOURCE_ROLE.NoisyContext:
      return 0.25;
    default:
      return 0.5;
  }
}

/**
 * Event impact: driven by importance, no longer the retired isStateChange flag.
 * evidence_only applies a down-weight so "attach only" does not score like "new development".
 */
function eventImpact(input: UrgencyScoreInputs): number {
  if (input.llmFailed) return LLM_FAILED_IMPACT;

  const base =
    input.importance && input.importance in IMPORTANCE_EVENT_IMPACT
      ? IMPORTANCE_EVENT_IMPACT[input.importance]
      : MISSING_IMPORTANCE_IMPACT;

  const dampen = input.mergeMode === 'evidence_only' ? EVIDENCE_ONLY_DAMPEN : 1;
  return clamp01(base * dampen);
}

function timeliness(mode: UrgencyScoreInputs['notificationMode']): number {
  return mode === 'historical_backfill' ? 0.25 : 1;
}

function directSignal(reasons: readonly string[]): number {
  if (reasons.includes('primary_authored')) return 1;
  if (reasons.includes('entity_keyword_hit')) return 0.65;
  return 0.4;
}

export type UrgencyTierInputs = {
  importance: UrgencyImportance | null;
  created: boolean;
  textChanged: boolean;
  llmFailed: boolean;
  notificationMode: 'realtime' | 'historical_backfill';
};

/**
 * Notification display tier: importance × new/delta; source role not involved.
 * Backfill forbids high; LLM failure → low; evidence-only → low (usually no push).
 */
export function resolveUrgencyDisplayTier(input: UrgencyTierInputs): UrgencyDisplayTier {
  if (input.llmFailed) return 'low';
  if (!input.created && !input.textChanged) return 'low';
  if (input.notificationMode === 'historical_backfill') return 'medium';

  if (input.created) {
    return input.importance === 'critical' || input.importance === 'high' ? 'high' : 'medium';
  }
  return input.importance === 'critical' ? 'high' : 'medium';
}

function weightedBreakdown(input: UrgencyScoreInputs): UrgencyScoreBreakdown {
  const breakdown: UrgencyScoreBreakdown = {
    eventImpact: eventImpact(input),
    sourceAuthority: sourceAuthority(input.sourceRole),
    semanticRelevance: semanticRelevance(input.semanticScore, input.minCosine),
    timeliness: timeliness(input.notificationMode),
    directSignal: directSignal(input.admissionReasons),
  };
  return {
    eventImpact: round4(breakdown.eventImpact),
    sourceAuthority: round4(breakdown.sourceAuthority),
    semanticRelevance: round4(breakdown.semanticRelevance),
    timeliness: round4(breakdown.timeliness),
    directSignal: round4(breakdown.directSignal),
  };
}

/**
 * Analysis uses weighted sum (0..1). For v4 alert display use computeUrgencyScore.
 */
export function computeWeightedUrgencyScore(input: UrgencyScoreInputs): number {
  const b = weightedBreakdown(input);
  return round4(
    clamp01(
      W_EVENT * b.eventImpact +
        W_SOURCE * b.sourceAuthority +
        W_SEMANTIC * b.semanticRelevance +
        W_TIME * b.timeliness +
        W_DIRECT * b.directSignal,
    ),
  );
}

/**
 * wake alert urgency: score is display-tier encoding; breakdown remains five-factor analysis.
 * Deterministic pure function; does not call the LLM.
 */
export function computeUrgencyScore(input: UrgencyScoreInputs): UrgencyScoreResult {
  const created = Boolean(input.created);
  const textChanged = Boolean(input.textChanged);
  const tier = resolveUrgencyDisplayTier({
    importance: input.importance,
    created,
    textChanged,
    llmFailed: input.llmFailed,
    notificationMode: input.notificationMode,
  });
  return {
    score: URGENCY_TIER_SCORE[tier],
    version: URGENCY_SCORE_VERSION,
    breakdown: weightedBreakdown(input),
  };
}
