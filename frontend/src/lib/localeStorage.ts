const LOCALE_STORAGE_KEY = 'clueark_web_locale';
/** Session-only: marketing site language override; does not persist workspace preference */
const PUBLIC_LANG_OVERRIDE_KEY = 'clueark_public_lang_override';

export type WebSupportedLocale = 'en' | 'zh-CN' | 'ja' | 'ko';

const SUPPORTED: WebSupportedLocale[] = ['en', 'zh-CN', 'ja', 'ko'];

export function normalizeLocale(raw: string | null | undefined): WebSupportedLocale {
  const s = (raw ?? '').trim();
  if (!s) return 'en';
  if (s === 'en' || /^en-/i.test(s)) return 'en';
  if (s === 'zh-CN' || s === 'zh' || /^zh-/i.test(s)) return 'zh-CN';
  if (s === 'ja' || /^ja-/i.test(s)) return 'ja';
  if (s === 'ko' || /^ko-/i.test(s)) return 'ko';
  return 'en';
}

export function getWebLocale(): WebSupportedLocale {
  if (typeof window === 'undefined') return 'en';
  try {
    const stored = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (stored && SUPPORTED.includes(stored as WebSupportedLocale)) {
      return stored as WebSupportedLocale;
    }
  } catch {
    // ignore
  }
  if (typeof navigator !== 'undefined' && navigator.language) {
    return normalizeLocale(navigator.language);
  }
  return 'en';
}

/**
 * Locale for API requests: marketing site session override beats workspace preference.
 * Avoids English UI but x-lang still zh-CN so topic titles do not switch.
 */
export function getRequestLocale(): WebSupportedLocale {
  return getPublicLangOverride() ?? getWebLocale();
}

/**
 * Display preference: signed-in account locale > local storage / device.
 * Not overridden by browsing the marketing site.
 */
export function resolvePreferredLocale(
  accountLocale?: string | null,
): WebSupportedLocale {
  if (accountLocale != null && String(accountLocale).trim()) {
    return normalizeLocale(accountLocale);
  }
  return getWebLocale();
}

export function setWebLocale(locale: WebSupportedLocale): void {
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // ignore
  }
}

export function getPublicLangOverride(): WebSupportedLocale | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(PUBLIC_LANG_OVERRIDE_KEY);
    if (raw && SUPPORTED.includes(raw as WebSupportedLocale)) {
      return raw as WebSupportedLocale;
    }
  } catch {
    // ignore
  }
  return null;
}

export function setPublicLangOverride(locale: WebSupportedLocale): void {
  try {
    sessionStorage.setItem(PUBLIC_LANG_OVERRIDE_KEY, locale);
  } catch {
    // ignore
  }
}

export function clearPublicLangOverride(): void {
  try {
    sessionStorage.removeItem(PUBLIC_LANG_OVERRIDE_KEY);
  } catch {
    // ignore
  }
}
