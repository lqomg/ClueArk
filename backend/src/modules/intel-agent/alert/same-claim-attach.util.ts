import { titleNearDupOverlap } from './soft-merge.util';

export type SameClaimCatalogCard = {
  id: string;
  title: string;
  summary?: string;
  /** Development primary timestamp (ms); used with probeAtMs for time-window filtering */
  timelineAtMs?: number;
};

export type SameClaimAttachHit = {
  id: string;
  jaccard: number;
  shared: number;
  coverageMin: number;
};

/**
 * Item title (or draft title) same-claim near-duplicate against the development catalog.
 * Hot path: across clusters, force tendency to attach the old card and avoid opening a new card for the same fact.
 *
 * When windowHours is set: item and candidate cards need valid timestamps and |Δt| ≤ window;
 * otherwise no forced attach (defer to LLM / new card) to avoid false merges on cross-week template titles.
 */
export function findSameClaimAttachTarget(
  claimTitle: string,
  catalog: SameClaimCatalogCard[],
  opts: {
    minSharedTokens: number;
    minTitleJaccard: number;
    /** coverageMin = shared / min(|A|,|B|); meeting either jaccard or coverageMin is sufficient */
    minCoverage?: number;
    excludeTerms?: string[];
    /** Temporal proximity window (hours); unset or ≤0 disables time filtering (test / offline only) */
    windowHours?: number;
    /** Current item publishedAt (ms) */
    probeAtMs?: number;
  },
): SameClaimAttachHit | null {
  const probe = String(claimTitle ?? '').trim();
  if (!probe || !catalog.length) return null;
  const minCoverage = opts.minCoverage ?? 0.5;
  const windowHours = opts.windowHours;
  const useWindow = windowHours != null && windowHours > 0;
  const probeAtMs = opts.probeAtMs ?? NaN;
  if (useWindow && (!Number.isFinite(probeAtMs) || probeAtMs <= 0)) {
    return null;
  }
  const windowMs = useWindow ? Math.max(1, windowHours!) * 3600_000 : 0;

  let best: SameClaimAttachHit | null = null;

  for (const card of catalog) {
    const title = String(card.title ?? '').trim();
    if (!title) continue;
    if (useWindow) {
      const cardAt = card.timelineAtMs ?? NaN;
      if (!Number.isFinite(cardAt) || cardAt <= 0) continue;
      if (Math.abs(cardAt - probeAtMs) > windowMs) continue;
    }
    const { jaccard, shared, coverageMin } = titleNearDupOverlap(
      probe,
      title,
      opts.excludeTerms ?? [],
    );
    if (shared < opts.minSharedTokens) continue;
    if (!(jaccard >= opts.minTitleJaccard || coverageMin >= minCoverage)) continue;
    const score = Math.max(jaccard, coverageMin);
    if (!best || score > Math.max(best.jaccard, best.coverageMin)) {
      best = { id: card.id, jaccard, shared, coverageMin };
    }
  }
  return best;
}
