import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import i18n, { changeWebLanguage } from '@/i18n';
import {
  clearPublicLangOverride,
  getPublicLangOverride,
  normalizeLocale,
  resolvePreferredLocale,
} from '@/lib/localeStorage';
import { useAuthStore } from '@/stores/authStore';

function isZhSeoPath(pathname: string): boolean {
  return pathname === '/zh-CN' || pathname.startsWith('/zh-CN/');
}

function isEnSeoHomePath(pathname: string): boolean {
  return pathname === '/' || pathname === '/discover';
}

function isPublicAuthPath(pathname: string): boolean {
  return (
    pathname === '/register' ||
    pathname === '/forgot-password' ||
    pathname === '/login'
  );
}

/**
 * Marketing site language:
 * - Default: account > stored > device
 * - `/zh-CN` URL wins (share/SEO)
 * - `/` redirects to `/zh-CN` when Chinese preferred
 * - No localStorage write; restore workspace pref after leaving marketing site
 */
export function PublicLocaleSync() {
  const { pathname, hash } = useLocation();
  const navigate = useNavigate();
  const token = useAuthStore((state) => state.token);
  const accountLocale = useAuthStore((state) => state.user?.locale ?? null);

  useEffect(() => {
    const onPublicSeo = isEnSeoHomePath(pathname) || isZhSeoPath(pathname);

    // Public auth pages: keep current/lang override so /zh-CN → /register stays Chinese
    if (isPublicAuthPath(pathname)) {
      const override = getPublicLangOverride();
      const preferred = override ?? resolvePreferredLocale(accountLocale);
      if (normalizeLocale(i18n.language) !== preferred) {
        changeWebLanguage(preferred, { persist: false });
      }
      return;
    }

    if (!onPublicSeo) {
      clearPublicLangOverride();
      const preferred = resolvePreferredLocale(accountLocale);
      if (normalizeLocale(i18n.language) !== preferred) {
        changeWebLanguage(preferred, { persist: false });
      }
      return;
    }

    // Chinese SEO path: URL is source of truth (share landing)
    if (isZhSeoPath(pathname)) {
      if (normalizeLocale(i18n.language) !== 'zh-CN') {
        changeWebLanguage('zh-CN', { persist: false });
      }
      return;
    }

    // English home: session override > account/device; Chinese pref → /zh-CN
    const override = getPublicLangOverride();
    const preferred = override ?? resolvePreferredLocale(accountLocale);

    if (preferred === 'zh-CN') {
      // When signed in do not rewrite `/` → `/zh-CN`: setSession races navigation,
      // blocking AuthDialog `/app/home` redirect; user stuck on marketing site.
      if (token) return;
      navigate(`/zh-CN${hash || ''}`, { replace: true });
      return;
    }

    if (normalizeLocale(i18n.language) !== preferred) {
      changeWebLanguage(preferred, { persist: false });
    }
  }, [pathname, hash, accountLocale, token, navigate]);

  return null;
}
