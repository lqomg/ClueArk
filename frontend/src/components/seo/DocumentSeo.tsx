import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import {
  isSeoPublicLocale,
  localeFromPublicPath,
  publicHomeUrl,
  siteOrigin,
  type SeoPublicLocale,
} from '@/lib/publicLocalePath';
import { normalizeLocale } from '@/lib/localeStorage';

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel: string, href: string, hreflang?: string) {
  const selector = hreflang
    ? `link[rel="${rel}"][hreflang="${hreflang}"]`
    : `link[rel="${rel}"]:not([hreflang])`;
  let el = document.head.querySelector(selector) as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.rel = rel;
    if (hreflang) el.hreflang = hreflang;
    document.head.appendChild(el);
  }
  el.href = href;
}

function applyPublicSeo(locale: SeoPublicLocale, title: string, description: string) {
  const url = publicHomeUrl(locale);
  const htmlLang = locale === 'zh-CN' ? 'zh-CN' : 'en';
  document.documentElement.lang = htmlLang;
  document.title = title;

  upsertMeta('name', 'description', description);
  upsertMeta('property', 'og:title', title);
  upsertMeta('property', 'og:description', description);
  upsertMeta('property', 'og:url', url);
  upsertMeta('property', 'og:locale', locale === 'zh-CN' ? 'zh_CN' : 'en_US');
  upsertMeta('name', 'twitter:title', title);
  upsertMeta('name', 'twitter:description', description);
  upsertLink('canonical', url);
  upsertLink('alternate', publicHomeUrl('en'), 'en');
  upsertLink('alternate', publicHomeUrl('zh-CN'), 'zh-CN');
  upsertLink('alternate', publicHomeUrl('en'), 'x-default');
}

/** Product area: avoid indexing */
function applyNoIndex() {
  upsertMeta('name', 'robots', 'noindex, nofollow');
}

function clearNoIndex() {
  const el = document.head.querySelector('meta[name="robots"]');
  if (el?.getAttribute('content')?.includes('noindex')) {
    el.remove();
  }
}

/**
 * Sync title/canonical/hreflang on public home by path;
 * noindex on `/app` etc. (with nginx X-Robots-Tag).
 */
export function DocumentSeo() {
  const { t, i18n } = useTranslation();
  const { pathname } = useLocation();

  useEffect(() => {
    if (pathname.startsWith('/app') || pathname.startsWith('/login') || pathname.startsWith('/register')) {
      applyNoIndex();
      return;
    }
    clearNoIndex();

    const fromPath = localeFromPublicPath(pathname);
    if (fromPath && isSeoPublicLocale(fromPath)) {
      // /discover same as home; canonical to locale home
      applyPublicSeo(fromPath, t('public.seoTitle'), t('public.seoDescription'));
      return;
    }

    // Other public pages: align html lang at minimum
    document.documentElement.lang = normalizeLocale(i18n.language);
    upsertLink('canonical', `${siteOrigin()}${pathname === '/' ? '/' : pathname}`);
  }, [pathname, t, i18n.language]);

  return null;
}
