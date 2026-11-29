import { isTauri } from '@/lib/platform';

/** 与移动端 `EXPO_PUBLIC_API_URL` 对齐的桌面端生产默认 API 根 */
const DEFAULT_DESKTOP_API_BASE = 'https://api.clueark.com/api';

function trimTrailingSlash(url: string): string {
  return url.replace(/\/$/, '');
}

function isAbsoluteHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

/**
 * 解析 HTTP API 根路径（含 `/api` 前缀）。
 *
 * - Web / tauri:dev：相对 `/api` 由 Nginx 或 Vite 代理到 backend。
 * - 打包后的 Tauri：无本地代理，必须使用绝对 URL，否则 `/api` 会命中 SPA fallback 返回 index.html。
 */
export function resolveApiBase(): string {
  const configured = trimTrailingSlash(import.meta.env.VITE_API_BASE ?? '');

  if (configured && isAbsoluteHttpUrl(configured)) {
    return configured;
  }

  const isPackagedDesktop = isTauri() && import.meta.env.PROD;
  if (isPackagedDesktop) {
    const desktopOverride = trimTrailingSlash(import.meta.env.VITE_DESKTOP_API_BASE ?? '');
    if (desktopOverride && isAbsoluteHttpUrl(desktopOverride)) {
      return desktopOverride;
    }
    return DEFAULT_DESKTOP_API_BASE;
  }

  return configured || '/api';
}

/** Socket.IO namespace `/notifications` 的 HTTP(S) 根（不含 path） */
export function resolveNotificationSocketOrigin(): string {
  const apiBase = resolveApiBase();
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost';
  const baseUrl = isAbsoluteHttpUrl(apiBase) ? apiBase : new URL(apiBase, origin).href;
  return new URL(baseUrl).origin;
}
