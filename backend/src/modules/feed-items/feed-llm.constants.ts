/** 入库 summary 仅存库上限（与 schema maxlength 一致） */
export const FEED_SUMMARY_STORE_MAX_CHARS = 50000;

export function normalizeSummaryForStore(summary: string): string {
  const s = summary.trim();
  if (s.length <= FEED_SUMMARY_STORE_MAX_CHARS) return s;
  return s.slice(0, FEED_SUMMARY_STORE_MAX_CHARS);
}
