import {
  ALERT_REALTIME_MAX_AGE_HOURS,
  FEED_ITEM_HISTORY_HOURS,
  isOlderThanHours,
} from './item-age.util';

describe('item age window', () => {
  const now = new Date('2026-09-03T09:00:00.000Z');

  it('keeps historyHours at 90 days', () => {
    expect(FEED_ITEM_HISTORY_HOURS).toBe(2160);
  });

  it('keeps realtime freshness at 72 hours', () => {
    expect(ALERT_REALTIME_MAX_AGE_HOURS).toBe(72);
  });

  it('isOlderThanHours is false inside the window and true outside', () => {
    expect(isOlderThanHours(new Date('2026-09-01T09:00:00.000Z'), now, 72)).toBe(false);
    expect(isOlderThanHours(new Date('2026-08-30T08:59:59.000Z'), now, 72)).toBe(true);
    expect(isOlderThanHours(new Date('2026-03-16T07:00:00.000Z'), now, FEED_ITEM_HISTORY_HOURS)).toBe(
      true,
    );
  });
});
