/** 展示用的完整指标字符串。旧数据若把单位拆开存放，只在值里还没有该单位时补一次。 */
export function metricDisplayValue(value: unknown, unit?: unknown): string {
  const text = String(value ?? '').trim();
  const suffix = String(unit ?? '').trim();
  if (!text) return '';
  if (!suffix || text.includes(suffix)) return text;
  return /^[%$€£¥]$/.test(suffix) ? `${text}${suffix}` : `${text} ${suffix}`;
}
