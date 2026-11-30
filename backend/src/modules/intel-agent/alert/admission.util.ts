import { cosineSimilarity } from '../../feed-items/feed-similarity.util';
import {
  isSocialItemSourceFeedEligible,
  resolveAuthorDevelopmentSkipReason,
  type FeedItemSocialMeta,
} from '../../feed-items/feed-social-classification.util';
import { normalizeMinCosine } from '../../monitors/monitor-match.util';
import {
  MONITOR_FEED_STRICTNESS,
  MONITOR_SOURCE_ROLE,
  bindingFeedStrictnessForSource,
  type MonitorSourceRole,
} from '../../monitors/monitor-source-role';
import { sourceRoleForMonitorSource } from '../../monitors/feed-item-monitor-match.context';
import type { MonitorJudgeSettings } from '../../monitors/monitor-judge.types';
import { normalizeMonitorJudge } from '../../monitors/monitor-judge.util';

export type AdmissionReason =
  | 'semantic_high'
  | 'entity_keyword_hit'
  | 'primary_authored';

export type AdmissionDecision =
  | {
      admitted: true;
      reasons: AdmissionReason[];
      semanticScore: number | null;
      sourceRole: MonitorSourceRole;
      quote: string;
    }
  | { admitted: false; sourceRole: MonitorSourceRole; reason: string };

/**
 * 实体硬撞开门的最低语义分（条目↔监控余弦）。
 * 低于此值的纯实体命中不再 admitted（仍可由 semantic_high / primary_authored 过线）。
 * reasonCode 记为 `entity_keyword_hit`（实体硬撞；不含 keywords）。
 */
export const ENTITY_HIT_MIN_SEMANTIC = 0.28;


/** Entities only; keywords are not admission terms. */
export function pickCoreEntityTerms(
  entities: string[] | null | undefined,
  _keywords: string[] | null | undefined = null,
  max = 12,
): string[] {
  const pooled: string[] = [];
  for (const x of entities ?? []) {
    const t = String(x || '').trim();
    if (!t || t.length < 2 || t.length > 40) continue;
    pooled.push(t);
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of pooled) {
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
    if (out.length >= max) break;
  }
  return out;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Title/quote hard-hit against core terms. */
export function textHardHitsCoreEntities(
  text: string,
  entities: string[] | null | undefined,
  keywords?: string[] | null,
): boolean {
  const hay = String(text ?? '')
    .trim()
    .toLowerCase();
  if (!hay) return false;
  const terms = pickCoreEntityTerms(entities, keywords)
    .map((t) => t.toLowerCase())
    .filter((t) => t.length >= 2);
  if (!terms.length) return false;
  return terms.some((term) => {
    if (/[\u3400-\u9fff]/.test(term) || term.length >= 3) {
      return hay.includes(term);
    }
    return new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(term)}([^\\p{L}\\p{N}]|$)`, 'iu').test(
      hay,
    );
  });
}

export function pickAdmissionQuote(params: {
  socialMeta: Partial<FeedItemSocialMeta> | null | undefined;
  title: string;
  summary?: string;
  maxLen: number;
}): string {
  const authored = String(params.socialMeta?.authoredText ?? '').trim();
  const quoted = String(params.socialMeta?.quotedText ?? '').trim();
  const combined = [authored, quoted].filter(Boolean).join('\n');
  if (combined) return combined.slice(0, params.maxLen);
  const title = String(params.title ?? '').trim();
  if (title) return title.slice(0, params.maxLen);
  return String(params.summary ?? '').trim().slice(0, params.maxLen);
}

export type DecideAdmissionInput = {
  bindings: unknown;
  sourceIds: unknown[];
  sourceId: string;
  minCosine: unknown;
  judge: MonitorJudgeSettings | Partial<MonitorJudgeSettings>;
  itemVec: number[] | null | undefined;
  monitorVec: number[] | null | undefined;
  socialMeta: Partial<FeedItemSocialMeta> | null | undefined;
  socialSourceMissingMeta: boolean;
  title: string;
  summary?: string;
  entities?: string[] | null;
  keywords?: string[] | null;
  /** 向量库已给出的余弦。没有条目/监控向量时用来做语义高与实体地板判断。 */
  precomputedSemanticScore?: number | null;
};

/**
 * 召回进场：语义高（minCosine）OR 实体硬撞（需语义分≥ENTITY_HIT_MIN_SEMANTIC）OR 主体源原创。
 * keywords 不再单独开门。不决定 wake/drop。
 */
export function decideAdmission(input: DecideAdmissionInput): AdmissionDecision {
  const cfg = normalizeMonitorJudge(input.judge);
  const sourceRole = sourceRoleForMonitorSource(
    input.bindings,
    input.sourceIds,
    input.sourceId,
  );
  const skipAuthor = resolveAuthorDevelopmentSkipReason(input.socialMeta);
  if (skipAuthor) {
    return { admitted: false, sourceRole, reason: skipAuthor };
  }

  const quote = pickAdmissionQuote({
    socialMeta: input.socialMeta,
    title: input.title,
    summary: input.summary,
    maxLen: cfg.quoteMaxLength,
  });

  const reasons: AdmissionReason[] = [];
  let semanticScore: number | null = null;

  // 1) primary subject feed：社交原发 / RSS·web 主源列表均优先进候选（写卡仍由 LLM 准则把关）
  if (sourceRole === MONITOR_SOURCE_ROLE.PrimarySubjectFeed) {
    const hasSocial = !!(input.socialMeta || input.socialSourceMissingMeta);
    if (hasSocial) {
      const feedStrictness = bindingFeedStrictnessForSource(
        input.bindings,
        input.sourceIds,
        input.sourceId,
      );
      const filtered = feedStrictness !== MONITOR_FEED_STRICTNESS.All;
      if (
        !input.socialMeta ||
        isSocialItemSourceFeedEligible(input.socialMeta, filtered)
      ) {
        if (!input.socialMeta && input.socialSourceMissingMeta) {
          reasons.push('primary_authored');
        } else if (input.socialMeta) {
          reasons.push('primary_authored');
        }
      }
    } else {
      // RSS/web 主源（如 Product Hunt）：标题常无实体词、语义难贴混合专题向量，仍按主源过线
      reasons.push('primary_authored');
    }
  }

  // 2) semantic high — 唯一高阈值 = 监控 minCosine
  const high = normalizeMinCosine(input.minCosine);
  const itemVec = input.itemVec;
  const monitorVec = input.monitorVec;
  if (itemVec?.length && monitorVec?.length) {
    semanticScore = cosineSimilarity(itemVec, monitorVec);
  } else if (
    typeof input.precomputedSemanticScore === 'number' &&
    Number.isFinite(input.precomputedSemanticScore)
  ) {
    semanticScore = input.precomputedSemanticScore;
  }
  if (semanticScore != null && semanticScore >= high) {
    reasons.push('semantic_high');
  }

  // 3) entity hard hit on title/quote — 仅 entities；且须达到语义地板（缺向量则不能靠实体过线）
  const hay = `${input.title}\n${quote}`;
  const entityHit = textHardHitsCoreEntities(hay, input.entities);
  if (
    entityHit &&
    semanticScore != null &&
    semanticScore >= ENTITY_HIT_MIN_SEMANTIC
  ) {
    reasons.push('entity_keyword_hit');
  }

  if (reasons.length === 0) {
    return { admitted: false, sourceRole, reason: 'admission_miss' };
  }

  if (!quote) {
    return { admitted: false, sourceRole, reason: 'empty_quote' };
  }

  return {
    admitted: true,
    reasons: [...new Set(reasons)],
    semanticScore,
    sourceRole,
    quote,
  };
}
