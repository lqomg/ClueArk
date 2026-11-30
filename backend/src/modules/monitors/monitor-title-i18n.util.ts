import {
  detectTextLocale,
  normalizeLocale,
  textLooksLikeLocale,
  type SupportedLocale,
} from '../../common/utils/locale.utils';

export type MonitorTitleI18nMap = {
  en?: string;
  'zh-CN'?: string;
  ja?: string;
  ko?: string;
};

export type MonitorDescriptionI18nMap = MonitorTitleI18nMap;

const LOCALE_KEYS = ['en', 'zh-CN', 'ja', 'ko'] as const;

function resolveFromMap(
  mapRaw: MonitorTitleI18nMap | null | undefined,
  localeRaw: string | null | undefined,
  fallback: string,
  maxLen: number,
): string {
  const locale: SupportedLocale = normalizeLocale(localeRaw);
  const map = mapRaw ?? {};
  const pick = (v: unknown): string | null => {
    if (typeof v !== 'string' || !v.trim()) return null;
    return v.trim().slice(0, maxLen);
  };
  return (
    pick(map[locale]) ??
    pick(map.en) ??
    pick(map['zh-CN']) ??
    String(fallback ?? '').trim().slice(0, maxLen)
  );
}

function normalizeMap(raw: unknown, maxLen: number): MonitorTitleI18nMap {
  if (!raw || typeof raw !== 'object') return {};
  const o = raw as Record<string, unknown>;
  const out: MonitorTitleI18nMap = {};
  for (const key of LOCALE_KEYS) {
    const v = o[key];
    if (typeof v === 'string' && v.trim()) {
      out[key] = v.trim().slice(0, maxLen);
    }
  }
  return out;
}

/** Subscriber locale → en → zh-CN → raw title */
export function resolveMonitorTitleI18n(
  titleI18n: MonitorTitleI18nMap | null | undefined,
  localeRaw: string | null | undefined,
  fallbackTitle: string,
): string {
  return resolveFromMap(titleI18n, localeRaw, fallbackTitle, 200);
}

export function normalizeMonitorTitleI18n(raw: unknown): MonitorTitleI18nMap {
  return normalizeMap(raw, 200);
}

/** Subscriber locale → en → zh-CN → raw description */
export function resolveMonitorDescriptionI18n(
  descriptionI18n: MonitorDescriptionI18nMap | null | undefined,
  localeRaw: string | null | undefined,
  fallbackDescription: string,
): string {
  return resolveFromMap(descriptionI18n, localeRaw, fallbackDescription, 4000);
}

export function normalizeMonitorDescriptionI18n(raw: unknown): MonitorDescriptionI18nMap {
  return normalizeMap(raw, 4000);
}

/**
 * Whether an official copy slot needs translation: empty, or non-source locale but not target-like (English residue counts as missing).
 */
export function copySlotNeedsTranslation(
  text: string | undefined,
  locale: SupportedLocale,
  sourceLocale: SupportedLocale,
): boolean {
  const v = text?.trim();
  if (!v) return true;
  if (locale === sourceLocale) return false;
  // Japanese slot with kanji only, no kana → indistinguishable from zh-CN; treat as untranslated (short text too)
  if (locale === 'ja' && sourceLocale === 'zh-CN' && !/[぀-ヿ]/.test(v)) return true;
  return !textLooksLikeLocale(v, locale);
}

/** Seed detected locale slot with source text (ops promote form initial values) */
export function seedMonitorCopyI18n(
  title: string,
  description: string,
): { titleI18n: MonitorTitleI18nMap; descriptionI18n: MonitorDescriptionI18nMap } {
  const locale = detectTextLocale(`${title}\n${description}`);
  const titleI18n: MonitorTitleI18nMap = {};
  const descriptionI18n: MonitorDescriptionI18nMap = {};
  const t = title.trim().slice(0, 200);
  const d = description.trim().slice(0, 4000);
  if (t) titleI18n[locale] = t;
  if (d) descriptionI18n[locale] = d;
  return { titleI18n, descriptionI18n };
}

/** promote / create official: zh-CN title and description must both be non-empty */
export function hasOfficialZhCnCopy(
  titleI18n: MonitorTitleI18nMap,
  descriptionI18n: MonitorDescriptionI18nMap,
): boolean {
  return Boolean(titleI18n['zh-CN']?.trim() && descriptionI18n['zh-CN']?.trim());
}

/** Canonical title: prefer en, else zh-CN, else any non-empty */
export function pickCanonicalTitle(titleI18n: MonitorTitleI18nMap, fallback: string): string {
  return resolveMonitorTitleI18n(titleI18n, 'en', fallback).slice(0, 200);
}

export function pickCanonicalDescription(
  descriptionI18n: MonitorDescriptionI18nMap,
  fallback: string,
): string {
  return resolveMonitorDescriptionI18n(descriptionI18n, 'en', fallback).slice(0, 4000);
}
