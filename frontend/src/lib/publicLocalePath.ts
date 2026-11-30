import type { WebSupportedLocale } from '@/lib/localeStorage';

/** 已做 SEO 预渲染 / hreflang 的公开语种 */
export const SEO_PUBLIC_LOCALES = ['en', 'zh-CN'] as const;
export type SeoPublicLocale = (typeof SEO_PUBLIC_LOCALES)[number];

const SITE_ORIGIN = 'https://clueark.com';

export function isSeoPublicLocale(locale: string): locale is SeoPublicLocale {
  return (SEO_PUBLIC_LOCALES as readonly string[]).includes(locale);
}

/** 公开首页路径：英文为 `/`，中文为 `/zh-CN` */
export function publicHomePath(locale: WebSupportedLocale): string {
  return locale === 'zh-CN' ? '/zh-CN' : '/';
}

export function publicHomeUrl(locale: SeoPublicLocale): string {
  const path = publicHomePath(locale);
  return path === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${path}`;
}

/**
 * 从公开路径解析 SEO 语种。
 * `/`、`/discover` → en；`/zh-CN`、`/zh-CN/...` → zh-CN；其它公开页返回 null（沿用 localStorage）。
 */
export function localeFromPublicPath(pathname: string): SeoPublicLocale | null {
  if (pathname === '/zh-CN' || pathname.startsWith('/zh-CN/')) return 'zh-CN';
  if (pathname === '/' || pathname === '/discover') return 'en';
  return null;
}

export function siteOrigin(): string {
  return SITE_ORIGIN;
}
