/** Full metric string for display. Legacy split unit fields: append unit only when absent from value. */
export function metricDisplayValue(value: unknown, unit?: unknown): string {
  const text = String(value ?? '').trim();
  const suffix = String(unit ?? '').trim();
  if (!text) return '';
  if (!suffix || text.includes(suffix)) return text;
  return /^[%$€£¥]$/.test(suffix) ? `${text}${suffix}` : `${text} ${suffix}`;
}
