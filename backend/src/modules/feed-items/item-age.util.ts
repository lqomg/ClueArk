/** Shared max item age for list / bootstrap (hours) = 90 days. */
export const FEED_ITEM_HISTORY_HOURS = 2160;

/** publishedAt older than this must not realtime-push (still in 90d list via historical_backfill). */
export const ALERT_REALTIME_MAX_AGE_HOURS = 72;

export function toEpochMs(value: Date | string | number | null | undefined): number | null {
  if (value == null) return null;
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

export function isOlderThanHours(
  publishedAt: Date | string | number | null | undefined,
  now: Date,
  hours: number,
): boolean {
  const publishedMs = toEpochMs(publishedAt);
  const nowMs = now.getTime();
  if (publishedMs == null || !Number.isFinite(nowMs) || !(hours > 0)) return false;
  return publishedMs < nowMs - hours * 3600_000;
}
