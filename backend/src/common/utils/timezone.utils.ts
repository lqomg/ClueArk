import dayjs = require('dayjs');
import utc = require('dayjs/plugin/utc');
import timezone = require('dayjs/plugin/timezone');

dayjs.extend(utc);
dayjs.extend(timezone);

/** 产品默认展示/日历分桶时区（与 User schema 默认一致） */
export const FALLBACK_APP_TIME_ZONE = 'Asia/Shanghai';

/** 新用户注册：设备上报 → 系统默认 → 硬编码兜底 */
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

/** IANA 标识校验（与 Node Intl 行为一致，不依赖 dayjs 内置区表差异） */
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

/** 某瞬时在该 IANA 时区下的日历日键 yyyy-MM-dd */
export function dateKeyInTimeZone(instant: Date, tz: string): string {
  return dayjs(instant).tz(tz).format('YYYY-MM-DD');
}

/**
 * 用户当地日历日 00:00:00.000 对应的 UTC 瞬时。
 * 用于「今日早报」窗口起点；非法时区由调用方先归一。
 */
export function startOfLocalDayUtc(instant: Date, tz: string): Date {
  const zone = isValidIanaTimeZone(tz) ? tz.trim() : FALLBACK_APP_TIME_ZONE;
  return dayjs(instant).tz(zone).startOf('day').utc().toDate();
}

/** 近 7 个日历日（含今天在 timeZone 下的日期），从旧到新 */
export function sevenDayTrendDateKeys(now: Date, tz: string): string[] {
  const today = dayjs(now).tz(tz);
  const keys: string[] = [];
  for (let i = 0; i < 7; i++) {
    keys.push(today.subtract(6 - i, 'day').format('YYYY-MM-DD'));
  }
  return keys;
}
