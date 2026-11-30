import type { WebSupportedLocale } from '@/lib/localeStorage';

/** Public locales with SEO prerender / hreflang */
export const SEO_PUBLIC_LOCALES = ['en', 'zh-CN'] as const;
export type SeoPublicLocale = (typeof SEO_PUBLIC_LOCALES)[number];

const SITE_ORIGIN = 'https://clueark.com';

export function isSeoPublicLocale(locale: string): locale is SeoPublicLocale {
  return (SEO_PUBLIC_LOCALES as readonly string[]).includes(locale);
}

/** Public home path: `/` for English, `/zh-CN` for Chinese */
export function publicHomePath(locale: WebSupportedLocale): string {
  return locale === 'zh-CN' ? '/zh-CN' : '/';
}

export function publicHomeUrl(locale: SeoPublicLocale): string {
  const path = publicHomePath(locale);
  return path === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${path}`;
}

/**
 * Parse SEO locale from public path.
 * `/`, `/discover` → en; `/zh-CN`, `/zh-CN/...` → zh-CN; other public paths → null (keep localStorage).
 */
export function localeFromPublicPath(pathname: string): SeoPublicLocale | null {
  if (pathname === '/zh-CN' || pathname.startsWith('/zh-CN/')) return 'zh-CN';
  if (pathname === '/' || pathname === '/discover') return 'en';
  return null;
}

export function siteOrigin(): string {
  return SITE_ORIGIN;
}
