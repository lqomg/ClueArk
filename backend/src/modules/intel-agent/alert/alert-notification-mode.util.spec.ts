import { resolveEffectiveAlertNotificationMode } from './alert-notification-mode.util';

describe('resolveEffectiveAlertNotificationMode', () => {
  const monitorCreatedAt = new Date('2026-07-21T10:04:34.928Z');
  const olderItem = new Date('2026-07-20T01:35:02.073Z');
  const newerItem = new Date('2026-07-21T11:38:02.709Z');

  it('keeps historical_backfill when already requested', () => {
    expect(
      resolveEffectiveAlertNotificationMode({
        requestedMode: 'historical_backfill',
        itemIngestedAt: newerItem,
        monitorCreatedAt,
      }),
    ).toBe('historical_backfill');
  });

  it('downgrades realtime when item was ingested before monitor creation', () => {
    expect(
      resolveEffectiveAlertNotificationMode({
        requestedMode: 'realtime',
        itemIngestedAt: olderItem,
        monitorCreatedAt,
      }),
    ).toBe('historical_backfill');
  });

  it('keeps realtime when item was ingested after monitor creation', () => {
    expect(
      resolveEffectiveAlertNotificationMode({
        requestedMode: 'realtime',
        itemIngestedAt: newerItem,
        monitorCreatedAt,
      }),
    ).toBe('realtime');
  });

  it('defaults missing requestedMode to realtime when item is newer', () => {
    expect(
      resolveEffectiveAlertNotificationMode({
        itemIngestedAt: newerItem,
        monitorCreatedAt,
      }),
    ).toBe('realtime');
  });

  it('keeps realtime when timestamps are missing (fail open for live path)', () => {
    expect(
      resolveEffectiveAlertNotificationMode({
        requestedMode: 'realtime',
        itemIngestedAt: null,
        monitorCreatedAt,
      }),
    ).toBe('realtime');
    expect(
      resolveEffectiveAlertNotificationMode({
        requestedMode: 'realtime',
        itemIngestedAt: olderItem,
        monitorCreatedAt: null,
      }),
    ).toBe('realtime');
  });

  it('downgrades realtime when publishedAt is older than 72h even if ingested after monitor creation', () => {
    const now = new Date('2026-09-03T09:00:00.000Z');
    expect(
      resolveEffectiveAlertNotificationMode({
        requestedMode: 'realtime',
        itemIngestedAt: now,
        monitorCreatedAt: new Date('2026-09-03T08:59:00.000Z'),
        itemPublishedAt: new Date('2026-03-16T07:00:00.000Z'),
        now,
      }),
    ).toBe('historical_backfill');
  });

  it('keeps realtime when publishedAt is within 72h and ingested after monitor creation', () => {
    const now = new Date('2026-09-03T09:00:00.000Z');
    expect(
      resolveEffectiveAlertNotificationMode({
        requestedMode: 'realtime',
        itemIngestedAt: now,
        monitorCreatedAt: new Date('2026-09-03T08:00:00.000Z'),
        itemPublishedAt: new Date('2026-09-02T12:00:00.000Z'),
        now,
      }),
    ).toBe('realtime');
  });

  it('does not apply publishedAt freshness when itemPublishedAt is missing', () => {
    const now = new Date('2026-09-03T09:00:00.000Z');
    expect(
      resolveEffectiveAlertNotificationMode({
        requestedMode: 'realtime',
        itemIngestedAt: now,
        monitorCreatedAt: new Date('2026-09-03T08:00:00.000Z'),
        now,
      }),
    ).toBe('realtime');
  });

  it('downgrades instant item published before monitorCreatedAt during cold-start (pending / catching_up) even within 72h', () => {
    const monitorCreated = new Date('2026-11-11T08:00:00.000Z');
    const ingestedAfter = new Date('2026-11-11T08:00:15.000Z');
    const publishedYesterday = new Date('2026-11-10T14:30:00.000Z');
    expect(
      resolveEffectiveAlertNotificationMode({
        requestedMode: 'realtime',
        itemIngestedAt: ingestedAfter,
        monitorCreatedAt: monitorCreated,
        itemPublishedAt: publishedYesterday,
        itemTimePrecision: 'instant',
        baselineStatus: 'pending',
        now: ingestedAfter,
      }),
    ).toBe('historical_backfill');
    expect(
      resolveEffectiveAlertNotificationMode({
        requestedMode: 'realtime',
        itemIngestedAt: ingestedAfter,
        monitorCreatedAt: monitorCreated,
        itemPublishedAt: publishedYesterday,
        itemTimePrecision: 'instant',
        baselineStatus: 'catching_up',
        now: ingestedAfter,
      }),
    ).toBe('historical_backfill');
  });

  it('keeps realtime for same-day day-precision notice during cold-start', () => {
    const monitorCreated = new Date('2026-11-11T08:00:00.000Z');
    const ingestedAfter = new Date('2026-11-11T10:30:00.000Z');
    const sameDayUtcMidnight = new Date('2026-11-11T00:00:00.000Z');
    expect(
      resolveEffectiveAlertNotificationMode({
        requestedMode: 'realtime',
        itemIngestedAt: ingestedAfter,
        monitorCreatedAt: monitorCreated,
        itemPublishedAt: sameDayUtcMidnight,
        itemTimePrecision: 'day',
        baselineStatus: 'catching_up',
        now: ingestedAfter,
      }),
    ).toBe('realtime');
  });

  it('downgrades day-precision item from two days before monitorCreatedAt during cold-start', () => {
    const monitorCreated = new Date('2026-11-11T14:00:00.000Z');
    const ingestedAfter = new Date('2026-11-11T14:01:00.000Z');
    const twoDaysBeforeUtcMidnight = new Date('2026-11-09T00:00:00.000Z');
    expect(
      resolveEffectiveAlertNotificationMode({
        requestedMode: 'realtime',
        itemIngestedAt: ingestedAfter,
        monitorCreatedAt: monitorCreated,
        itemPublishedAt: twoDaysBeforeUtcMidnight,
        itemTimePrecision: 'day',
        baselineStatus: 'pending',
        now: ingestedAfter,
      }),
    ).toBe('historical_backfill');
  });
});
