/** Semantic relevance: API stores 0–1; UI shows a 0–100 integer */

export function relevanceToPercent(score: number): number {
  if (!Number.isFinite(score)) return 0;
  return Math.min(100, Math.max(0, Math.round(score * 100)));
}

export function percentToRelevance(percent: number): number {
  if (!Number.isFinite(percent)) return 0;
  return Math.min(1, Math.max(0, Math.round(percent) / 100));
}

export const MONITOR_MIN_COSINE_UI_MIN = 0.3;
export const MONITOR_MIN_COSINE_UI_MAX = 0.8;

export function clampMonitorMinCosineUi(value: number): number {
  return Math.min(MONITOR_MIN_COSINE_UI_MAX, Math.max(MONITOR_MIN_COSINE_UI_MIN, value));
}

export const MIN_COSINE_PRESETS = [
  { value: 0.35, key: 'loose' as const },
  { value: 0.45, key: 'normal' as const },
  { value: 0.55, key: 'balanced' as const },
  { value: 0.7, key: 'strict' as const },
];
