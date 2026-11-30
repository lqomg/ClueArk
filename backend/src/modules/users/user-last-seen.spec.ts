import { shouldTouchLastSeen, USER_LAST_SEEN_THROTTLE_MS } from './user-last-seen';

describe('shouldTouchLastSeen', () => {
  const now = Date.parse('2026-07-29T12:00:00.000Z');

  it('touches when never seen', () => {
    expect(shouldTouchLastSeen(undefined, now)).toBe(true);
    expect(shouldTouchLastSeen(null, now)).toBe(true);
  });

  it('skips within throttle window', () => {
    const recent = new Date(now - USER_LAST_SEEN_THROTTLE_MS + 60_000);
    expect(shouldTouchLastSeen(recent, now)).toBe(false);
  });

  it('touches after throttle window', () => {
    const old = new Date(now - USER_LAST_SEEN_THROTTLE_MS - 1);
    expect(shouldTouchLastSeen(old, now)).toBe(true);
  });
});
