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
 * 官网语言：
 * - 默认：账号语言 > 本地已存 > 设备语言
 * - `/zh-CN` URL 优先（分享/SEO）
 * - `/` 若偏好中文则跳到 `/zh-CN`
 * - 不写 localStorage；离开官网后恢复工作台偏好
 */
export function PublicLocaleSync() {
  const { pathname, hash } = useLocation();
  const navigate = useNavigate();
  const token = useAuthStore((state) => state.token);
  const accountLocale = useAuthStore((state) => state.user?.locale ?? null);

  useEffect(() => {
    const onPublicSeo = isEnSeoHomePath(pathname) || isZhSeoPath(pathname);

    // 公开认证页：保留当前语言 / 官网覆盖，避免从 /zh-CN 点进 /register 被切回英文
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

    // 中文 SEO 路径：URL 说了算（便于分享落地）
    if (isZhSeoPath(pathname)) {
      if (normalizeLocale(i18n.language) !== 'zh-CN') {
        changeWebLanguage('zh-CN', { persist: false });
      }
      return;
    }

    // 英文首页路径：会话覆盖 > 账号/设备偏好；中文偏好则导向 /zh-CN
    const override = getPublicLangOverride();
    const preferred = override ?? resolvePreferredLocale(accountLocale);

    if (preferred === 'zh-CN') {
      // 已登录时不要改写 `/` → `/zh-CN`：登录成功会立刻 setSession，若此处抢导航，
      // 会盖掉 AuthDialog 完成后的 `/app/home` 跳转，表现为停在官网只显示「打开工作台」。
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
