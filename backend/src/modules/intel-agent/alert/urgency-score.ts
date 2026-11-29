import { MONITOR_SOURCE_ROLE } from '../../monitors/monitor-source-role';
import { normalizeMinCosine } from '../../monitors/monitor-match.util';

export const URGENCY_SCORE_VERSION = 'v4';

export type UrgencyDisplayTier = 'high' | 'medium' | 'low';

/** 写入 urgencyScore，对齐客户端 ≥0.75 高 / ≥0.45 中。 */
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
  /** authorDevelopment.importance；缺省走中性档 */
  importance: UrgencyImportance | null;
  /** authorDevelopment.mergeMode；evidence_only 对 eventImpact 降权 */
  mergeMode: UrgencyMergeMode | null;
  llmFailed: boolean;
  notificationMode: 'realtime' | 'historical_backfill';
  /** 是否新建进展卡片；缺省按合并处理 */
  created?: boolean;
  /** 合并时进展文案是否变更；evidence_only 为 false */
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
 * importance → eventImpact（仅写入 breakdown，供运营分析）。
 * v4 起展示档由 resolveUrgencyDisplayTier 决定，不再用加权和切高/中/低。
 */
const IMPORTANCE_EVENT_IMPACT: Record<UrgencyImportance, number> = {
  critical: 0.95,
  high: 0.85,
  medium: 0.5,
};

const MISSING_IMPORTANCE_IMPACT = 0.45;
const LLM_FAILED_IMPACT = 0.35;
/** 仅追加证据、无新文案时的 eventImpact 系数 */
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
 * 事件冲击：由 importance 驱动，不再依赖已退役的 isStateChange。
 * evidence_only 再乘降权，避免「只挂证据」与「新写进展」同分。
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
 * 通知展示档：重要性 × 新建/增量；信源角色不参与。
 * 回填禁止高；LLM 失败为低；只挂证据为低（通常不推送）。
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
 * 分析用加权和（0..1）。v4 告警展示请用 computeUrgencyScore。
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
 * wake 告警紧急度：score 为展示档编码，breakdown 仍是五项分析。
 * 确定性纯函数；不调用 LLM。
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
