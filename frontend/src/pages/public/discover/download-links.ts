import { normalizeLocale } from '@/lib/localeStorage';

/**
 * Client download links (sole source for marketing download section).
 * Release script scripts/app-release/publish.mjs fills URLs by key name,
 * Do not change key names, quotes, or colon format.
 */
export const DOWNLOAD_LINKS = {
  ios: "https://apps.apple.com/app/id6787583552",
  "google-play": "https://play.google.com/store/apps/details?id=com.sensenotify.app",
  windows: "https://r2.clueark.com/app/ClueArk-desktop-v1.1.5-79.exe",
  "windows-msi": "https://r2.clueark.com/app/ClueArk-desktop-v1.1.5-79.msi",
  macos: "https://r2.clueark.com/app/ClueArk-desktop-v1.1.3-77.dmg",
  "android-apk": "https://r2.clueark.com/app/ClueArk-android-v1.0.124-142.apk",
} as const;

const DEFAULT_PUBLIC_WEB_ORIGIN = 'https://clueark.com';

/**
 * App Store landing: Apple web forces storefront by visitor IP,
 * Bare /app/id… from China IP redirects to /cn/iphone/today; set region explicitly:
 * Chinese → /cn/ store; iOS → itms-apps deep link; else bare URL by Apple IP routing.
 */
export function resolveAppStoreHref(language: string): string {
  const base = DOWNLOAD_LINKS.ios;
  if (normalizeLocale(language) === 'zh-CN') {
    return base.replace('apps.apple.com/app/', 'apps.apple.com/cn/app/');
  }
  if (typeof navigator !== 'undefined' && /iPhone|iPad|iPod/i.test(navigator.userAgent)) {
    return base.replace('https://apps.apple.com/', 'itms-apps://itunes.apple.com/');
  }
  return base;
}

/** Mobile QR target: marketing discover downloads (absolute URL) */
export function getMobileDownloadPageUrl(): string {
  const raw = (import.meta.env.VITE_PUBLIC_WEB_ORIGIN || DEFAULT_PUBLIC_WEB_ORIGIN).trim();
  const origin = raw.replace(/\/+$/, '') || DEFAULT_PUBLIC_WEB_ORIGIN;
  return `${origin}/discover#download`;
}
