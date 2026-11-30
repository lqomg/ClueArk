import dayjs = require('dayjs');
import utc = require('dayjs/plugin/utc');
import timezone = require('dayjs/plugin/timezone');

dayjs.extend(utc);
dayjs.extend(timezone);

/** Product default display/calendar bucket timezone (matches User schema default) */
export const FALLBACK_APP_TIME_ZONE = 'Asia/Shanghai';

/** New user signup: device → system default → hardcoded fallback */
export function resolveUserTimeZoneForSignup(
  clientTimeZone?: string | null,
  systemDefaultTimezone?: string | null,
): string {
  const fromClient = clientTimeZone?.trim();
  if (fromClient && isValidIanaTimeZone(fromClient)) return fromClient;
  const fromSettings = systemDefaultTimezone?.trim();
  if (fromSettings && isValidIanaTimeZone(fromSettings)) return fromSettings;
  return FALLBACK_APP_TIME_ZONE;
}

/** Validate IANA ids (matches Node Intl; not dayjs tz table differences) */
export function isValidIanaTimeZone(tz: string): boolean {
  const s = tz?.trim();
  if (!s || s.length > 120) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: s }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

/** Calendar day key yyyy-MM-dd for an instant in the IANA timezone */
export function dateKeyInTimeZone(instant: Date, tz: string): string {
  return dayjs(instant).tz(tz).format('YYYY-MM-DD');
}

/**
 * UTC instant of local calendar day 00:00:00.000 for the user.
 * Morning briefing window start; normalize invalid timezones upstream.
 */
export function startOfLocalDayUtc(instant: Date, tz: string): Date {
  const zone = isValidIanaTimeZone(tz) ? tz.trim() : FALLBACK_APP_TIME_ZONE;
  return dayjs(instant).tz(zone).startOf('day').utc().toDate();
}

/** Last 7 calendar days in timeZone (including today), oldest first */
export function sevenDayTrendDateKeys(now: Date, tz: string): string[] {
  const today = dayjs(now).tz(tz);
  const keys: string[] = [];
  for (let i = 0; i < 7; i++) {
    keys.push(today.subtract(6 - i, 'day').format('YYYY-MM-DD'));
  }
  return keys;
}
