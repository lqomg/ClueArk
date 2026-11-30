import {
  cosineAvgToQuality01,
  heatIndexFromSignals,
  heatLogNorm,
} from './monitor-intelligence.util';

describe('heatLogNorm', () => {
  it('is 0 for empty or invalid, 1 at cap', () => {
    expect(heatLogNorm(0, 8)).toBe(0);
    expect(heatLogNorm(-1, 8)).toBe(0);
    expect(heatLogNorm(8, 8)).toBe(1);
    expect(heatLogNorm(20, 8)).toBe(1);
  });

  it('gives first events more weight than linear', () => {
    expect(heatLogNorm(1, 8)).toBeGreaterThan(1 / 8);
    expect(heatLogNorm(2, 8)).toBeGreaterThan(heatLogNorm(1, 8));
    expect(heatLogNorm(2, 8)).toBeLessThan(0.6);
  });
});

describe('cosineAvgToQuality01', () => {
  it('maps 0.40–0.80 to 0–1', () => {
    expect(cosineAvgToQuality01(0.4)).toBe(0);
    expect(cosineAvgToQuality01(0.6)).toBeCloseTo(0.5, 5);
    expect(cosineAvgToQuality01(0.8)).toBe(1);
    expect(cosineAvgToQuality01(0.2)).toBe(0);
  });
});

describe('heatIndexFromSignals', () => {
  it('is 0 when all signals are empty', () => {
    expect(heatIndexFromSignals(0, 0, 0, 0, 0)).toBe(0);
  });

  it('stays 0 when there are no wakes, quality, hits, or developments', () => {
    expect(heatIndexFromSignals(0, 0, 0, 0, 0)).toBe(0);
  });

  it('developments alone still produce a small score', () => {
    const onlyDev = heatIndexFromSignals(0, 0, 0, 0, 2);
    expect(onlyDev).toBeGreaterThan(0);
    expect(onlyDev).toBeLessThan(2);
  });

  it('keeps headroom between mid and hot monitors', () => {
    const mid = heatIndexFromSignals(1, 3, 0.55, 2, 2);
    const hot = heatIndexFromSignals(8, 40, 0.7, 8, 15);
    expect(mid).toBeGreaterThan(2);
    expect(mid).toBeLessThan(5);
    expect(hot).toBeGreaterThan(8);
    expect(hot).toBeLessThan(10);
    expect(hot - mid).toBeGreaterThan(3);
  });
});
