import { sevenDayTrendDateKeys } from '../../common/utils/timezone.utils';

const clamp01 = (x: number) => Math.min(1, Math.max(0, Number.isFinite(x) ? x : 0));

/** 边际递减：第 1 条权重大，接近 cap 后几乎不再涨。 */
export function heatLogNorm(count: number, cap: number): number {
  if (!(count > 0) || !(cap > 0)) return 0;
  return clamp01(Math.log1p(count) / Math.log1p(cap));
}

/**
 * 余弦均分 → 0..1 质量。低于 0.40 不计，0.80 封顶。
 * 列表路径应传 urgency 均分（已是 0..1），不要走这条。
 */
export function cosineAvgToQuality01(avgCosine: number): number {
  return clamp01((avgCosine - 0.4) / 0.4);
}

/**
 * 热度唯一实现：列表 / Brief / 读路径共用。改公式只改这里。
 * quality01：列表用 Alert.urgencyScore 均分；Brief 用 cosineAvgToQuality01。
 * activeSourceCount：时间窗内命中的去重信源，不是绑定总数。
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