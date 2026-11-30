/** Mainland China IANA time zones devices may report (incl. deprecated aliases). Excludes HK, Taipei. */
const MAINLAND_CHINA_TIME_ZONES = new Set([
  'Asia/Shanghai',
  'Asia/Urumqi',
  'Asia/Chongqing',
  'Asia/Harbin',
  'Asia/Kashgar',
  'PRC',
]);

export function isMainlandChinaTimeZone(timeZone: string | null | undefined): boolean {
  const tz = typeof timeZone === 'string' ? timeZone.trim() : '';
  return MAINLAND_CHINA_TIME_ZONES.has(tz);
}

/** Read raw device time zone; null if unreadable, no fallback to Asia/Shanghai. */
export function readDeviceTimeZoneRaw(): string | null {
  try {
    if (typeof Intl === 'undefined' || typeof Intl.DateTimeFormat !== 'function') return null;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone?.trim();
    return tz || null;
  } catch {
    return null;
  }
}

/** When TZ unreadable, do not treat as mainland; avoids defaulting overseas users to phone login. */
export function isLikelyMainlandChina(): boolean {
  return isMainlandChinaTimeZone(readDeviceTimeZoneRaw());
}
