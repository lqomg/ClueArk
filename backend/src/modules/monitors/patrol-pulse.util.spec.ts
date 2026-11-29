import {
  buildPatrolPulsePublic,
  maxDate,
  shouldShowFilterLine,
  sourcePatrolAt,
} from './patrol-pulse.util';

describe('patrol-pulse.util', () => {
  it('sourcePatrolAt prefers social/web success and rss lastPolledAt', () => {
    expect(
      sourcePatrolAt({
        kind: 'social',
        lastPolledAt: new Date('2026-01-01T00:00:00Z'),
        social: { lastSuccessAt: new Date('2026-01-02T00:00:00Z') },
      })?.toISOString(),
    ).toBe('2026-01-02T00:00:00.000Z');
    expect(
      sourcePatrolAt({
        kind: 'web',
        web: { lastSuccessAt: new Date('2026-01-03T00:00:00Z') },
      })?.toISOString(),
    ).toBe('2026-01-03T00:00:00.000Z');
    expect(
      sourcePatrolAt({
        kind: 'rss',
        lastPolledAt: new Date('2026-01-04T00:00:00Z'),
      })?.toISOString(),
    ).toBe('2026-01-04T00:00:00.000Z');
  });

  it('maxDate picks latest', () => {
    const a = new Date('2026-01-01T00:00:00Z');
    const b = new Date('2026-01-05T00:00:00Z');
    expect(maxDate([null, a, b, undefined])?.toISOString()).toBe(
      '2026-01-05T00:00:00.000Z',
    );
  });

  it('showFilterLine only when drops exist', () => {
    expect(shouldShowFilterLine(0)).toBe(false);
    expect(shouldShowFilterLine(3)).toBe(true);
  });

  it('buildPatrolPulsePublic serializes ISO', () => {
    const pulse = buildPatrolPulsePublic({
      sourceCount: 2,
      lastPatrolAt: new Date('2026-01-02T00:00:00Z'),
      dropCount: 4,
      reviewedCount: 5,
    });
    expect(pulse).toEqual({
      lastPatrolAt: '2026-01-02T00:00:00.000Z',
      sourceCount: 2,
      dropCount: 4,
      reviewedCount: 5,
      showFilterLine: true,
    });
  });
});
