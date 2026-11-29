import {
  evaluateSourceCoverage,
  resolveMonitorSourceCoverageStatus,
} from './monitor-source-coverage.util';
import { normalizeSourceCoverageStatusValue } from './monitor.serialize';

describe('monitor-source-coverage.util', () => {
  it('resolveMonitorSourceCoverageStatus', () => {
    expect(resolveMonitorSourceCoverageStatus(0)).toBe('no_sources');
    expect(resolveMonitorSourceCoverageStatus(1)).toBe('ready');
  });

  it('normalizeSourceCoverageStatusValue keeps known statuses and falls back by sourceCount', () => {
    expect(normalizeSourceCoverageStatusValue('ready', 0)).toBe('ready');
    expect(normalizeSourceCoverageStatusValue('weak', 2)).toBe('weak');
    expect(normalizeSourceCoverageStatusValue('no_sources', 5)).toBe('no_sources');
    expect(normalizeSourceCoverageStatusValue('unknown', 3)).toBe('ready');
    expect(normalizeSourceCoverageStatusValue('unknown', 0)).toBe('no_sources');
  });

  it('evaluateSourceCoverage marks no primary or weak-only as weak', () => {
    expect(
      evaluateSourceCoverage({
        sourceCount: 0,
        bindings: [],
      }),
    ).toBe('no_sources');

    expect(
      evaluateSourceCoverage({
        sourceCount: 2,
        bindings: [
          { sourceId: 'a', role: 'reference_source' },
          { sourceId: 'b', role: 'reference_source' },
        ],
      }),
    ).toBe('weak');

    expect(
      evaluateSourceCoverage({
        sourceCount: 1,
        bindings: [{ sourceId: 'help', role: 'primary_subject_feed' }],
        sourcesMeta: [
          {
            id: 'help',
            displayName: '帮助中心',
            url: 'https://example.com/help',
          },
        ],
      }),
    ).toBe('weak');

    expect(
      evaluateSourceCoverage({
        sourceCount: 1,
        bindings: [{ sourceId: 'ok', role: 'primary_subject_feed' }],
        sourcesMeta: [
          {
            id: 'ok',
            displayName: '公告列表',
            url: 'https://example.com/notices',
          },
        ],
      }),
    ).toBe('ready');

    expect(
      evaluateSourceCoverage({
        sourceCount: 1,
        bindings: [{ sourceId: 'sm', role: 'primary_subject_feed' }],
        sourcesMeta: [
          {
            id: 'sm',
            displayName: 'Sitemap',
            url: 'https://example.com/sitemap.xml',
            webMode: 'sitemap',
          },
        ],
      }),
    ).toBe('weak');
  });
});
