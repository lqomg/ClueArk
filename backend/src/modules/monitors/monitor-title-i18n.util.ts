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

/** 订阅者 locale → en → zh-CN → title 原文 */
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

/** 订阅者 locale → en → zh-CN → description 原文 */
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
 * 官方文案槽是否需要补译：空，或非源语言槽却不像目标语言（英文残留也算缺失）。
 */
export function copySlotNeedsTranslation(
  text: string | undefined,
  locale: SupportedLocale,
  sourceLocale: SupportedLocale,
): boolean {
  const v = text?.trim();
  if (!v) return true;
  if (locale === sourceLocale) return false;
  // 日语槽里只有汉字、没有假名 → 与中文不可区分，按未译处理（短文本也适用）
  if (locale === 'ja' && sourceLocale === 'zh-CN' && !/[぀-ヿ]/.test(v)) return true;
  return !textLooksLikeLocale(v, locale);
}

/** 将原文预填到检测出的 locale 槽位（运营 promote 表单初始值） */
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

/** promote / create 官方：zh-CN 标题与描述均须非空 */
export function hasOfficialZhCnCopy(
  titleI18n: MonitorTitleI18nMap,
  descriptionI18n: MonitorDescriptionI18nMap,
): boolean {
  return Boolean(titleI18n['zh-CN']?.trim() && descriptionI18n['zh-CN']?.trim());
}

/** canonical title：优先 en，否则 zh-CN，再否则任意非空 */
export function pickCanonicalTitle(titleI18n: MonitorTitleI18nMap, fallback: string): string {
  return resolveMonitorTitleI18n(titleI18n, 'en', fallback).slice(0, 200);
}

export function pickCanonicalDescription(
  descriptionI18n: MonitorDescriptionI18nMap,
  fallback: string,
): string {
  return resolveMonitorDescriptionI18n(descriptionI18n, 'en', fallback).slice(0, 4000);
}
