const LOCALE_STORAGE_KEY = 'clueark_web_locale';
/** 仅本次会话：官网语言切换覆盖，不写工作台偏好 */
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
 * API 请求用语言：官网临时切换（session）优先于工作台偏好。
 * 避免 UI 已是 English，但 x-lang 仍发 zh-CN 导致专题标题不切换。
 */
export function getRequestLocale(): WebSupportedLocale {
  return getPublicLangOverride() ?? getWebLocale();
}

/**
 * 展示用偏好：已登录账号语言 > 本地已存/设备语言。
 * 不会因为逛官网而被临时覆盖。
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
