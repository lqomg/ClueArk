import { cosineSimilarity } from '../../feed-items/feed-similarity.util';

/** Hot-path attach vector shadow: log only; does not change decisions. Thresholds from prod samples. */
export const ATTACH_VECTOR_SHADOW = {
  /** Time window (hours) vs candidate card timeline */
  windowHours: 48,
  /** ≥ this → log prefer (if enforce, bias attach) */
  preferMinCosine: 0.82,
  /** [gray, prefer) → gray band */
  grayMinCosine: 0.68,
  /** Max catalog cards to compare primary evidence vectors */
  candidateCap: 20,
} as const;

export type AttachVectorShadowBand = 'prefer' | 'gray' | 'none';

export type AttachVectorShadowCandidate = {
  id: string;
  primaryEvidenceItemId: string | null;
  timelineAtMs: number;
};

export type AttachVectorShadowHit = {
  band: AttachVectorShadowBand;
  bestDevelopmentId: string | null;
  bestCosine: number | null;
  inWindow: number;
  scored: number;
};

export function classifyAttachVectorShadowBand(
  cosine: number | null | undefined,
  opts: { preferMinCosine: number; grayMinCosine: number } = ATTACH_VECTOR_SHADOW,
): AttachVectorShadowBand {
  if (cosine == null || !Number.isFinite(cosine)) return 'none';
  if (cosine >= opts.preferMinCosine) return 'prefer';
  if (cosine >= opts.grayMinCosine) return 'gray';
  return 'none';
}

/**
 * Within time window, find development primary evidence most similar to itemVec; shadow logging only.
 */
export function pickAttachVectorShadowHit(input: {
  itemVec: number[] | null | undefined;
  itemPublishedAtMs: number;
  candidates: AttachVectorShadowCandidate[];
  vectorsByFeedItemId: Map<string, number[]>;
  windowHours?: number;
  preferMinCosine?: number;
  grayMinCosine?: number;
  candidateCap?: number;
}): AttachVectorShadowHit {
  const windowHours = input.windowHours ?? ATTACH_VECTOR_SHADOW.windowHours;
  const preferMinCosine = input.preferMinCosine ?? ATTACH_VECTOR_SHADOW.preferMinCosine;
  const grayMinCosine = input.grayMinCosine ?? ATTACH_VECTOR_SHADOW.grayMinCosine;
  const candidateCap = input.candidateCap ?? ATTACH_VECTOR_SHADOW.candidateCap;
  const empty: AttachVectorShadowHit = {
    band: 'none',
    bestDevelopmentId: null,
    bestCosine: null,
    inWindow: 0,
    scored: 0,
  };
  const itemVec = input.itemVec;
  if (!itemVec?.length || !Number.isFinite(input.itemPublishedAtMs)) return empty;

  const windowMs = Math.max(1, windowHours) * 3600_000;
  const inWindow = input.candidates
    .filter((c) => {
      if (!c.primaryEvidenceItemId) return false;
      if (!Number.isFinite(c.timelineAtMs) || c.timelineAtMs <= 0) return false;
      return Math.abs(c.timelineAtMs - input.itemPublishedAtMs) <= windowMs;
    })
    .slice(0, Math.max(1, candidateCap));

  let bestId: string | null = null;
  let bestCos: number | null = null;
  let scored = 0;
  for (const c of inWindow) {
    const v = input.vectorsByFeedItemId.get(String(c.primaryEvidenceItemId));
    if (!v?.length) continue;
    const cos = cosineSimilarity(itemVec, v);
    scored += 1;
    if (bestCos == null || cos > bestCos) {
      bestCos = cos;
      bestId = c.id;
    }
  }

  return {
    band: classifyAttachVectorShadowBand(bestCos, { preferMinCosine, grayMinCosine }),
    bestDevelopmentId: bestId,
    bestCosine: bestCos == null ? null : Math.round(bestCos * 10000) / 10000,
    inWindow: inWindow.length,
    scored,
  };
}