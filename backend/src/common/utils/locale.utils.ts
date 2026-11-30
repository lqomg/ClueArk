export const SUPPORTED_LOCALES = ['en', 'zh-CN', 'ja', 'ko'] as const;

export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export const FALLBACK_APP_LOCALE: SupportedLocale = 'en';

/** Target language names in LLM prompts (prompts are Chinese; language names stay Chinese) */
export const LOCALE_OUTPUT_LABEL: Record<SupportedLocale, string> = {
  en: '英语',
  'zh-CN': '简体中文',
  ja: '日语',
  ko: '韩语',
};

export function normalizeLocale(raw: string | null | undefined): SupportedLocale {
  const s = (raw ?? '').trim();
  if (!s) return FALLBACK_APP_LOCALE;
  if (s === 'en' || /^en-/i.test(s)) return 'en';
  if (s === 'zh-CN' || s === 'zh' || /^zh-/i.test(s)) return 'zh-CN';
  if (s === 'ja' || /^ja-/i.test(s)) return 'ja';
  if (s === 'ko' || /^ko-/i.test(s)) return 'ko';
  return FALLBACK_APP_LOCALE;
}

export function isSupportedLocale(raw: string): raw is SupportedLocale {
  return (SUPPORTED_LOCALES as readonly string[]).includes(raw);
}

export function resolveAppDefaultLocale(fromEnv: string | undefined): SupportedLocale {
  const trimmed = fromEnv?.trim();
  if (trimmed && isSupportedLocale(trimmed)) return trimmed;
  return FALLBACK_APP_LOCALE;
}

type ScriptCounts = {
  cjk: number;
  kana: number;
  hangul: number;
  latin: number;
  scored: number;
};

function countScripts(text: string): ScriptCounts {
  const letters = text.replace(/\s+/g, '');
  const cjk = (letters.match(/[\u4e00-\u9fff]/g) ?? []).length;
  const kana = (letters.match(/[\u3040-\u30ff]/g) ?? []).length;
  const hangul = (letters.match(/[\uac00-\ud7af]/g) ?? []).length;
  const latin = (letters.match(/[A-Za-z]/g) ?? []).length;
  return { cjk, kana, hangul, latin, scored: cjk + kana + hangul + latin };
}

/**
 * Heuristic: does body already look like target locale (skip empty translate / post-check / short-text cache gate).
 * Short text (scored < 8) is lenient. CJK ratios ignore Latin proper nouns so
 * translations like "Google Gemini and DeepMind models…" are not rejected from cache due to English brand share.
 */
export function textLooksLikeLocale(text: string, locale: SupportedLocale): boolean {
  const s = text.trim();
  if (!s) return true;
  const { cjk, kana, hangul, latin, scored } = countScripts(s);
  if (scored < 8) return true;
  const asian = cjk + kana + hangul;

  switch (locale) {
    case 'zh-CN':
      // No Han → not Chinese; with Han use CJK ratio excluding Latin brands from denominator
      if (cjk === 0) return false;
      if (asian > 0) return kana === 0 && hangul / asian < 0.1 && cjk / asian >= 0.7;
      return false;
    case 'ja':
      // Require kana: Han-only text is more likely Chinese
      return kana > 0 && asian > 0 && (cjk + kana) / asian >= 0.35;
    case 'ko':
      return hangul > 0 && asian > 0 && hangul / asian >= 0.35;
    case 'en':
    default:
      return latin / scored >= 0.55 && cjk / scored < 0.2 && hangul / scored < 0.2;
  }
}

/**
 * Persisted locale: prefer request locale, but use script detection when body does not match,
 * avoiding zh-CN label + English body permanently skipping translation on read path.
 */
export function resolvePersistLocale(
  title: string,
  summary: string,
  requestedRaw?: string | null,
): SupportedLocale {
  const raw = String(requestedRaw ?? '').trim();
  const requested = raw ? normalizeLocale(raw) : FALLBACK_APP_LOCALE;
  const t = String(title ?? '').trim();
  const s = String(summary ?? '').trim();
  if (
    (!t || textLooksLikeLocale(t, requested)) &&
    (!s || textLooksLikeLocale(s, requested))
  ) {
    return requested;
  }
  return detectTextLocale(`${t}\n${s}`);
}

/**
 * Heuristic locale of canonical text (stored on developments.locale).
 * Falls back to FALLBACK_APP_LOCALE (en) when unknown.
 */
export function detectTextLocale(text: string): SupportedLocale {
  const s = text.trim();
  if (!s) return FALLBACK_APP_LOCALE;
  const { cjk, kana, hangul, latin, scored } = countScripts(s);
  if (scored < 8) return FALLBACK_APP_LOCALE;

  const koShare = hangul / scored;
  const jaShare = (cjk + kana) / scored;
  const zhShare = cjk / scored;
  const enShare = latin / scored;

  if (koShare >= 0.35) return 'ko';
  if (kana > 0 && jaShare >= 0.35) return 'ja';
  if (zhShare >= 0.35 && kana === 0 && hangul / scored < 0.1) return 'zh-CN';
  if (enShare >= 0.55 && zhShare < 0.2 && hangul / scored < 0.2) return 'en';
  return FALLBACK_APP_LOCALE;
}
