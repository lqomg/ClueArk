/** Normalize monitor ↔ feed-item match cosine threshold */

export const DEFAULT_MIN_COSINE = 0.45;

export function normalizeMinCosine(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(1, Math.max(0, value))
    : DEFAULT_MIN_COSINE;
}
