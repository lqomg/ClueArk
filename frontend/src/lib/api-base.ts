import { isTauri } from '@/lib/platform';

/** Desktop production default API root, aligned with mobile `EXPO_PUBLIC_API_URL` */
const DEFAULT_DESKTOP_API_BASE = 'https://api.clueark.com/api';

function trimTrailingSlash(url: string): string {
  return url.replace(/\/$/, '');
}

function isAbsoluteHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

/**
 * Resolve HTTP API root (includes `/api` prefix).
 *
 * - Web / tauri:dev: relative `/api` proxied to backend by Nginx or Vite.
 * - Packaged Tauri: no local proxy; must use absolute URL or `/api` hits SPA fallback (index.html).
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

/** HTTP(S) origin for Socket.IO namespace `/notifications` (excludes path) */
export function resolveNotificationSocketOrigin(): string {
  const apiBase = resolveApiBase();
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost';
  const baseUrl = isAbsoluteHttpUrl(apiBase) ? apiBase : new URL(apiBase, origin).href;
  return new URL(baseUrl).origin;
}
