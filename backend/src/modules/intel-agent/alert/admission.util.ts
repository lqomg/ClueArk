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
 * Min semantic score (item↔monitor cosine) for entity hard-hit admission.
 * Pure entity hits below this are not admitted (semantic_high / primary_authored may still pass).
 * reasonCode is `entity_keyword_hit` (entity hard-hit; not keywords).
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
  /** Cosine from vector store; used for semantic_high and entity floor when item/monitor vectors missing. */
  precomputedSemanticScore?: number | null;
};

/**
 * Recall admission: semantic_high (minCosine) OR entity hard-hit (semantic≥ENTITY_HIT_MIN_SEMANTIC) OR primary-authored.
 * Keywords alone no longer admit. Does not decide wake/drop.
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

  // 1) primary subject feed: social originals / RSS·web primaries prefer admission (card write still LLM-gated)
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
      // RSS/web primary (e.g. Product Hunt): titles often lack entities; still admit as primary
      reasons.push('primary_authored');
    }
  }

  // 2) semantic high — sole high threshold = monitor minCosine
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

  // 3) entity hard hit on title/quote — entities only; needs semantic floor (no vectors → no entity-only pass)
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
