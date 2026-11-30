import { sevenDayTrendDateKeys } from '../../common/utils/timezone.utils';

const clamp01 = (x: number) => Math.min(1, Math.max(0, Number.isFinite(x) ? x : 0));

/** Diminishing returns: first item weighs most; near cap growth flattens. */
export function heatLogNorm(count: number, cap: number): number {
  if (!(count > 0) || !(cap > 0)) return 0;
  return clamp01(Math.log1p(count) / Math.log1p(cap));
}

/**
 * Cosine average → 0..1 quality. Below 0.40 counts as zero; caps at 0.80.
 * List path should pass urgency average (already 0..1); do not use this helper there.
 */
export function cosineAvgToQuality01(avgCosine: number): number {
  return clamp01((avgCosine - 0.4) / 0.4);
}

/**
 * Single heat implementation shared by list / Brief / read paths. Change formula only here.
 * quality01: list uses Alert.urgencyScore average; Brief uses cosineAvgToQuality01.
 * activeSourceCount: distinct sources with hits in the window, not total bindings.
 */
export function heatIndexFromSignals(
  count24h: number,
  count7d: number,
  quality01: number,
  activeSourceCount: number,
  developmentCount: number,
): number {
  const raw =
    0.3 * heatLogNorm(count24h, 8) +
    0.22 * heatLogNorm(count7d, 40) +
    0.22 * heatLogNorm(developmentCount, 20) +
    0.18 * clamp01(quality01) +
    0.08 * heatLogNorm(activeSourceCount, 10);
  return Math.round(raw * 100) / 10;
}

export function emptySevenDayTrend(viewerTimeZone: string): { date: string; count: number }[] {
  return sevenDayTrendDateKeys(new Date(), viewerTimeZone).map((date) => ({ date, count: 0 }));
}