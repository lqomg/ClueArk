export const PUBLIC_MONITOR_CATEGORIES = [
  'person',
  'company',
  'policy',
  'technology',
  'business',
  'event',
  'other',
] as const;

export type PublicMonitorCategory = (typeof PUBLIC_MONITOR_CATEGORIES)[number];

/** Retired enum values → new bucket (normalize on read, avoid breaking legacy docs in UI) */
const LEGACY_PUBLIC_MONITOR_CATEGORY_MAP: Record<string, PublicMonitorCategory> = {
  science: 'technology',
  lifestyle: 'other',
  entertainment: 'other',
  news: 'other',
  travel: 'other',
};

export function normalizePublicMonitorCategory(raw: unknown): PublicMonitorCategory {
  if (typeof raw !== 'string') return 'other';
  if ((PUBLIC_MONITOR_CATEGORIES as readonly string[]).includes(raw)) {
    return raw as PublicMonitorCategory;
  }
  return LEGACY_PUBLIC_MONITOR_CATEGORY_MAP[raw] ?? 'other';
}
