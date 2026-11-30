import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import { tr, intlLocaleTag } from '@/i18n/tr';

dayjs.extend(utc);
dayjs.extend(timezone);

export const FALLBACK_USER_TIMEZONE = 'Asia/Shanghai';

/** Common IANA time zones (profile dropdown); other valid IANA IDs may be entered manually */
export const COMMON_IANA_TIME_ZONES = [
  'Asia/Shanghai',
  'Asia/Hong_Kong',
  'Asia/Taipei',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Asia/Singapore',
  'UTC',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Paris',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Australia/Sydney',
] as const;

export function normalizeUserTimeZone(tz: string | null | undefined): string {
  const s = typeof tz === 'string' ? tz.trim() : '';
  if (!s) return FALLBACK_USER_TIMEZONE;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: s });
    const probe = dayjs('2020-01-01T12:00:00Z').tz(s);
    if (!probe.isValid()) return FALLBACK_USER_TIMEZONE;
    return s;
  } catch {
    return FALLBACK_USER_TIMEZONE;
  }
}

/** Browser/device IANA time zone; falls back to product default when invalid */
export function getDeviceTimeZone(): string {
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.DateTimeFormat === 'function') {
      return normalizeUserTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
    }
  } catch {
    // ignore
  }
  return FALLBACK_USER_TIMEZONE;
}

/** UTC offset label for time zone (e.g. UTC+8) */
export function getUtcOffsetLabel(tz?: string): string {
  const timeZone = normalizeUserTimeZone(tz);
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'shortOffset',
    }).formatToParts(new Date());
    const name = parts.find((p) => p.type === 'timeZoneName')?.value ?? '';
    if (name.startsWith('GMT')) return `UTC${name.slice(3)}`;
    return name;
  } catch {
    return '';
  }
}

/** HH:MM:SS in user timezone */
export function formatUserLocalTime(now: Date, tz?: string): string {
  const timeZone = normalizeUserTimeZone(tz);
  try {
    return new Intl.DateTimeFormat(intlLocaleTag(), {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(now);
  } catch {
    return dayjs(now).tz(timeZone).format('HH:mm:ss');
  }
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

/** Calendar date at day precision (user time zone) */
export function formatDayDate(iso: string, timeZone?: string): string {
  const d = dayjs(iso).tz(normalizeUserTimeZone(timeZone));
  if (!d.isValid()) return '—';
  return d.format('YYYY-MM-DD');
}

/**
 * Short relative-to-now copy.
 * - &lt;24h: minutes / hours
 * - 1–3 days: N days ago (avoid awkward "35 hours ago")
 * - Earlier: absolute YYYY-MM-DD (user TZ, default product TZ)
 */
export function relTimeIso(iso: string | null, timeZone?: string): string {
  if (!iso) return '—';
  const t = dayjs(iso).valueOf();
  if (Number.isNaN(t)) return '—';
  const diff = Date.now() - t;
  if (diff < 0) return formatDayDate(iso, timeZone);
  const m = Math.floor(diff / 60000);
  if (m < 1) return tr('datetime.justNow');
  if (m < 60) return tr('datetime.minutesAgo', { count: m });
  const h = Math.floor(m / 60);
  if (h < 24) return tr('datetime.hoursAgo', { count: h });
  if (diff <= THREE_DAYS_MS) {
    const d = Math.max(1, Math.floor(h / 24));
    return tr('datetime.daysAgo', { count: d });
  }
  return formatDayDate(iso, timeZone);
}

/**
 * Latest key clues etc.: today / yesterday / weekday within week on user calendar, else short absolute time.
 */
export function formatClueMetaTime(iso: string, timeZone: string): string {
  const event = dayjs(iso).tz(timeZone);
  if (!event.isValid()) return '—';
  const now = dayjs().tz(timeZone);
  const hm = event.format('HH:mm');
  const eventDay = event.format('YYYY-MM-DD');
  const todayDay = now.format('YYYY-MM-DD');
  const yestDay = now.subtract(1, 'day').format('YYYY-MM-DD');

  if (event.valueOf() > now.valueOf() + 60_000) {
    return `${event.year()}/${event.month() + 1}/${event.date()} ${hm}`;
  }
  if (eventDay === todayDay) return tr('datetime.today', { time: hm });
  if (eventDay === yestDay) return tr('datetime.yesterday', { time: hm });

  const msAgo = now.valueOf() - event.valueOf();
  if (msAgo >= 0 && msAgo < SEVEN_DAYS_MS) {
    const weekday = new Intl.DateTimeFormat(intlLocaleTag(), { weekday: 'short' }).format(event.toDate());
    return `${weekday} ${hm}`;
  }

  const y = event.year();
  const mo = event.month() + 1;
  const day = event.date();
  if (y === now.year()) return `${mo}/${day} ${hm}`;
  return `${y}/${mo}/${day} ${hm}`;
}

export type TimePrecision = 'instant' | 'day';

/** Lightweight time beside chat bubbles: HH:mm today, month/day when earlier */
export function formatChatMessageTime(
  iso: string | null | undefined,
  timeZone: string,
): string {
  if (!iso) return '';
  const event = dayjs(iso).tz(normalizeUserTimeZone(timeZone));
  if (!event.isValid()) return '';
  const now = dayjs().tz(normalizeUserTimeZone(timeZone));
  const hm = event.format('HH:mm');
  if (event.format('YYYY-MM-DD') === now.format('YYYY-MM-DD')) return hm;
  if (event.year() === now.year()) return `${event.format('M/D')} ${hm}`;
  return `${event.format('YYYY/M/D')} ${hm}`;
}

/** Card header: short absolute time (user TZ); day precision shows date only */
export function feedCardAbsoluteShort(
  iso: string,
  timeZone: string,
  precision: TimePrecision = 'instant',
): string {
  const d = dayjs(iso).tz(timeZone);
  if (!d.isValid()) return '—';
  if (precision === 'day') return d.format('M/D');
  return d.format('M/D HH:mm');
}

/** Notification list: relative today / yesterday HH:mm / earlier MM-DD HH:mm (user TZ) */
export function formatNotificationListTime(
  iso: string | null,
  timeZone: string,
): { display: string; absolute: string } {
  if (!iso) return { display: '—', absolute: '' };
  const event = dayjs(iso).tz(timeZone);
  if (!event.isValid()) return { display: '—', absolute: '' };

  const absolute = event.format('MM-DD HH:mm');
  const now = dayjs().tz(timeZone);
  const hm = event.format('HH:mm');
  const eventDay = event.format('YYYY-MM-DD');
  const todayDay = now.format('YYYY-MM-DD');
  const yestDay = now.subtract(1, 'day').format('YYYY-MM-DD');

  if (event.valueOf() > now.valueOf() + 60_000) {
    return { display: absolute, absolute };
  }

  if (eventDay === todayDay) {
    const diff = Date.now() - event.valueOf();
    if (diff < 60_000) return { display: tr('datetime.justNow'), absolute };
    if (diff < 3600_000) {
      const min = Math.floor(diff / 60_000);
      if (min >= 45) return { display: tr('datetime.hoursAgo', { count: 1 }), absolute };
      return { display: tr('datetime.minutesAgo', { count: min }), absolute };
    }
    const hr = Math.floor(diff / 3600_000);
    return { display: tr('datetime.hoursAgo', { count: hr }), absolute };
  }

  if (eventDay === yestDay) {
    return { display: tr('datetime.yesterday', { time: hm }), absolute };
  }

  return { display: absolute, absolute };
}

/** Align with app: relative within 24h; short absolute after, avoid redundant "1d ago · started 1d ago" */
export const DEVELOPMENT_LIST_REL_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Development list time (home cards / topic timeline):
 * relative within 24h; ≥24h short absolute in user TZ (M/D HH:mm); day precision date only.
 */
export function formatDevelopmentListTime(
  iso: string | null | undefined,
  timeZone: string,
  precision: TimePrecision = 'instant',
): { display: string; absolute: string } {
  if (!iso) return { display: '—', absolute: '' };
  const d = dayjs(iso);
  const t = d.valueOf();
  if (Number.isNaN(t)) return { display: '—', absolute: '' };

  const absolute = feedCardAbsoluteShort(iso, timeZone, precision);
  if (precision === 'day') return { display: absolute, absolute };

  const diff = Date.now() - t;
  if (diff < 0) return { display: absolute, absolute };

  if (diff < DEVELOPMENT_LIST_REL_WINDOW_MS) {
    if (diff < 60_000) return { display: tr('datetime.justNow'), absolute };
    if (diff < 3600_000) {
      const min = Math.floor(diff / 60_000);
      return { display: tr('datetime.minutesAgo', { count: min }), absolute };
    }
    const hr = Math.floor(diff / 3600_000);
    return { display: tr('datetime.hoursAgo', { count: hr }), absolute };
  }

  return { display: absolute, absolute };
}

export function formatClusterTimeHint(earliestIso: string | null | undefined): string {
  if (!earliestIso) return '';
  const t = dayjs(earliestIso).valueOf();
  if (Number.isNaN(t)) return '';
  const diffH = Math.floor((Date.now() - t) / 3600000);
  if (diffH < 1) return tr('datetime.hoursAgo', { count: 1 });
  if (diffH < 48) return tr('datetime.hoursAgo', { count: diffH });
  const d = Math.floor(diffH / 24);
  return tr('datetime.daysAgo', { count: d });
}

export function formatTimelineStampParts(
  publishedAt: string,
  timeZone: string,
  precision: TimePrecision = 'instant',
): { datePart: string; timePart: string } | null {
  if (!publishedAt) return null;
  const d = dayjs(publishedAt).tz(timeZone);
  if (!d.isValid()) return null;
  if (precision === 'day') return { datePart: d.format('M/D'), timePart: '' };
  return { datePart: d.format('M/D'), timePart: d.format('HH:mm') };
}

/** List/admin pages: short date-time (user TZ); day precision shows date only */
export function formatShortDateTime(
  iso: string | null | undefined,
  timeZone: string,
  precision: TimePrecision = 'instant',
): string {
  if (!iso) return '—';
  const d = dayjs(iso).tz(timeZone);
  if (!d.isValid()) return '—';
  if (precision === 'day') return d.format('YYYY/MM/DD');
  return d.format('YYYY/MM/DD HH:mm');
}
