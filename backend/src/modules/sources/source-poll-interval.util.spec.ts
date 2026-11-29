import {
  pollIntervalBounds,
  resolveEffectivePollIntervalSec,
  shouldDeferUnmonitoredPoll,
  SOURCE_POLL_MAX_SEC,
  SOURCE_POLL_MIN_SEC,
} from './source-poll-interval.util';

describe('source poll interval utilities', () => {
  const bounds = pollIntervalBounds({
    defaultSec: 600,
    unmonitoredDefaultSec: 43200,
  });

  it('exposes hardcoded min/max bounds', () => {
    expect(bounds.min).toBe(SOURCE_POLL_MIN_SEC);
    expect(bounds.max).toBe(SOURCE_POLL_MAX_SEC);
  });

  it('uses the normal default interval for monitored sources without a custom interval', () => {
    expect(
      resolveEffectivePollIntervalSec({
        pollIntervalSec: null,
        monitoredByCount: 2,
        bounds,
      }),
    ).toBe(600);
  });

  it('uses twelve hours as the minimum interval for unmonitored sources', () => {
    expect(
      resolveEffectivePollIntervalSec({
        pollIntervalSec: null,
        monitoredByCount: 0,
        bounds,
      }),
    ).toBe(43200);

    expect(
      resolveEffectivePollIntervalSec({
        pollIntervalSec: 120,
        monitoredByCount: 0,
        bounds,
      }),
    ).toBe(43200);
  });

  it('keeps a custom interval that is longer than the unmonitored default', () => {
    expect(
      resolveEffectivePollIntervalSec({
        pollIntervalSec: 86400,
        monitoredByCount: 0,
        bounds,
      }),
    ).toBe(86400);
  });

  it('defers due unmonitored sources when their last poll is still inside the long interval', () => {
    const now = new Date('2026-07-07T12:00:00.000Z');
    const deferredUntil = shouldDeferUnmonitoredPoll({
      now,
      lastPolledAt: new Date('2026-07-07T06:00:00.000Z'),
      nextPollAt: new Date('2026-07-07T06:10:00.000Z'),
      pollIntervalSec: null,
      monitoredByCount: 0,
      bounds,
    });

    expect(deferredUntil).toEqual(new Date('2026-07-07T18:00:00.000Z'));
  });

  it('schedules never-polled unmonitored sources instead of polling them immediately on startup', () => {
    const now = new Date('2026-07-07T12:00:00.000Z');
    const deferredUntil = shouldDeferUnmonitoredPoll({
      now,
      lastPolledAt: null,
      nextPollAt: null,
      pollIntervalSec: null,
      monitoredByCount: 0,
      bounds,
    });

    expect(deferredUntil).toEqual(new Date('2026-07-08T00:00:00.000Z'));
  });

  it('does not defer monitored sources', () => {
    const now = new Date('2026-07-07T12:00:00.000Z');
    const deferredUntil = shouldDeferUnmonitoredPoll({
      now,
      lastPolledAt: new Date('2026-07-07T11:59:00.000Z'),
      nextPollAt: new Date('2026-07-07T12:00:00.000Z'),
      pollIntervalSec: null,
      monitoredByCount: 1,
      bounds,
    });

    expect(deferredUntil).toBeNull();
  });
});
