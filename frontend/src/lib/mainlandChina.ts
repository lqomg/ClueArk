/** 设备会上报的中国大陆 IANA 时区（含已废弃别名）。不含香港、台北。 */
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

/** 读原始设备时区；读不到返回 null，不回落到 Asia/Shanghai。 */
export function readDeviceTimeZoneRaw(): string | null {
  try {
    if (typeof Intl === 'undefined' || typeof Intl.DateTimeFormat !== 'function') return null;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone?.trim();
    return tz || null;
  } catch {
    return null;
  }
}

/** 无法读取时区时不当作大陆，避免把海外用户默认到手机号。 */
export function isLikelyMainlandChina(): boolean {
  return isMainlandChinaTimeZone(readDeviceTimeZoneRaw());
}
