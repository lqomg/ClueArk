import {
  normalizePublicMonitorCategory,
  PUBLIC_MONITOR_CATEGORIES,
} from './public-monitor-category';

describe('normalizePublicMonitorCategory', () => {
  it('preserves every supported category', () => {
    for (const category of PUBLIC_MONITOR_CATEGORIES) {
      expect(normalizePublicMonitorCategory(category)).toBe(category);
    }
  });

  it('uses other for missing or unknown values', () => {
    expect(normalizePublicMonitorCategory('unknown')).toBe('other');
    expect(normalizePublicMonitorCategory(null)).toBe('other');
  });

  it('maps retired categories into the converged set', () => {
    expect(normalizePublicMonitorCategory('science')).toBe('technology');
    expect(normalizePublicMonitorCategory('lifestyle')).toBe('other');
    expect(normalizePublicMonitorCategory('entertainment')).toBe('other');
    expect(normalizePublicMonitorCategory('news')).toBe('other');
    expect(normalizePublicMonitorCategory('travel')).toBe('other');
  });
});
