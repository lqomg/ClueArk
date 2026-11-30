import { FEED_ITEM_HISTORY_HOURS } from '../../feed-items/item-age.util';

/** Cold-start engineering constants (not in system_settings / ops forms). */
export const COLD_START = {
  /** Evidence time window (hours); same hard cut as item ingest via FEED_ITEM_HISTORY_HOURS (90d). */
  historyHours: FEED_ITEM_HISTORY_HOURS,
  /**
   * Hard cap on recall universe (semantic + keyword + primary + recent window, deduped, pre-cluster-fold).
   * Not equal to "only evaluate this many" — see sync/asyncEvaluateCap for eval budget.
   */
  universeCap: 400,
  /**
   * Full-window keyword/entity hard-hit recall cap (half oldest / half newest; see splitDualEndRecallCap).
   */
  keywordRecallCap: 150,
  /** Recent-window forced channel: keyword hard hits within this many hours */
  recentWindowHours: 720,
  /** Recent-window forced channel item cap (kept first when truncating universe) */
  recentRecallCap: 100,
  /** Qdrant score_threshold = max(0, minCosine - gap) */
  evidenceScoreGap: 0.05,
  /** Poll interval (sec) while waiting for reindex / vectors */
  pollIntervalSec: 5,
  /** Max seconds waiting for reindex */
  pollMaxSec: 180,
  /** Min items with ready vectors in evidence pool */
  minVectorReady: 20,
  /** Max seconds waiting for vectors */
  vectorWaitMaxSec: 90,
  /** Primary recent seed cap (merged into universe; no extra eval quota channel) */
  primarySeedCap: 12,
  /**
   * Sync skeleton: after cluster fold, evaluate this many cluster reps in time order (blocks create ready).
   * Budget M′ for the earliest baseline developments.
   */
  syncEvaluateCap: 30,
  /** Async completion: max additional event reps after sync */
  asyncEvaluateCap: 170,
  /** Items per baseline_backfill job; remainder continues */
  asyncBatchSize: 20,
  /**
   * Cross-cluster near-dup: two reps merge to one event only if |ΔpublishedAt| ≤ window (hours).
   * Generic temporal proximity, not topic-bound.
   */
  nearDupWindowHours: 72,
  /**
   * Offline consolidate cross-cluster near-dup: min item-vector cosine.
   * Hot-path attach no longer uses this threshold (no 0.78 force).
   */
  nearDupMinCosine: 0.78,
  /** Offline consolidate: title near-dup min Jaccard (after monitor entities + stopwords removed) */
  titleNearDupMinJaccard: 0.45,
  /** Title near-dup: min shared content tokens */
  titleNearDupMinSharedTokens: 2,
  /**
   * Hot-path same-claim force attach (cross-cluster): title near-dup rule;
   * on hit, skip attach LLM and empty-string new card.
   * Item publishedAt / card timelineAt must fall in sameClaimWindowHours
   * to avoid wrong attach on cross-session template titles (e.g. FOMC).
   */
  sameClaimMinTitleJaccard: 0.45,
  sameClaimMinSharedTokens: 3,
  sameClaimMinCoverage: 0.5,
  /** Hot-path same-claim force attach: time window (hours); aligned with softMergeWindowHours */
  sameClaimWindowHours: 72,
  /** Offline consolidate: temporal proximity window (hours) */
  softMergeWindowHours: 72,
  /**
   * Offline gray-zone recall min cosine. Hot-path attach no longer sorts/truncates candidates by cosine.
   */
  softMergeRecallMinCosine: 0.65,
  /** Hot-path editor catalog: hard cap by timelineAt newest→oldest */
  developmentCatalogCap: 120,
  /** Hot-path deep read: recent N cards in full from catalog (plus same-cluster cards) */
  developmentFocusRecent: 20,
  /** Catalog one-line blurb max chars from summary */
  developmentCatalogBlurbMax: 80,
  /** Attach writing: hard cap on card evidence brief (excludes this new item) */
  cardEvidenceBriefCap: 12,
  /** Brief title truncate */
  cardEvidenceTitleMax: 400,
  /** Brief quote truncate from item summary */
  cardEvidenceQuoteMax: 1000,
  /** Development substantive update beat hard cap (latest N) */
  developmentUpdateCap: 20,
  /** Post-cold-start full-window consolidate max developments scanned */
  consolidateCap: 120,
  /** Ops offline cleanup scan cap (covers existing splits on this monitor) */
  consolidateAdminCap: 300,
  /** Gray-zone offline attach max unevaluated pairs */
  consolidateGrayZonePairCap: 40,
} as const;