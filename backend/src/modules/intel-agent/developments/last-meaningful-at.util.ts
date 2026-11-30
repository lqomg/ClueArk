/** Read path: backfill missing lastMeaningfulAt from Alert times; no DB write. */

export function isoFromUnknown(value: unknown): string | null {
  if (value == null || value === '') return null;
  const d = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

export function fillLastMeaningfulAtIfMissing(
  item: { lastMeaningfulAt: string | null },
  fallbackIso: string | null | undefined,
): void {
  if (item.lastMeaningfulAt) return;
  const iso = isoFromUnknown(fallbackIso);
  if (!iso) return;
  item.lastMeaningfulAt = iso;
}