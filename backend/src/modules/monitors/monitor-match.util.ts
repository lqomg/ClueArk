/** 监控 ↔ 条目匹配阈值归一化 */

export const DEFAULT_MIN_COSINE = 0.45;

export function normalizeMinCosine(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(1, Math.max(0, value))
    : DEFAULT_MIN_COSINE;
}
