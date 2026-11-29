import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import { tr, intlLocaleTag } from '@/i18n/tr';

dayjs.extend(utc);
dayjs.extend(timezone);

export const FALLBACK_USER_TIMEZONE = 'Asia/Shanghai';

/** 常用 IANA 时区（个人中心下拉）；亦可手动输入其它合法 IANA 标识 */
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

/** 浏览器/设备 IANA 时区，无效时回退产品默认 */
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

/** 时区 UTC 偏移标签（如 UTC+8） */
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

/** 精确到日的日历日期（用户时区） */
export function formatDayDate(iso: string, timeZone?: string): string {
  const d = dayjs(iso).tz(normalizeUserTimeZone(timeZone));
  if (!d.isValid()) return '—';
  return d.format('YYYY-MM-DD');
}

/**
 * 相对「现在」的简短文案。
 * - &lt;24h：分钟 / 小时
 * - 1～3 天：N 天前（不再出现「35 小时前」）
 * - 更早：具体日期 YYYY-MM-DD（用户时区，缺省回退产品默认时区）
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
 * 最新关键线索等：在用户日历下区分今天 / 昨天 / 周内星期几，否则短绝对时间。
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

/** 会话气泡旁轻量时间：今天仅 HH:mm，更早带月日 */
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

/** 卡片顶行：短绝对时间（用户时区）；day 精度只显示日期 */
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

/** 通知列表：今天相对 / 昨天 HH:mm / 更早 MM-DD HH:mm（用户时区） */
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

/** 与 App 一致：24h 内相对；更早短绝对，避免「1天前 · 始于 1天前」 */
export const DEVELOPMENT_LIST_REL_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * 进展列表时间（首页卡 / 专题时间线共用）：
 * 24h 内相对；≥24h 为用户时区短绝对（M/D HH:mm）；day 精度只显示日期。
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

/** 列表/管理页：短日期时间（用户时区）；day 精度只显示日期 */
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
