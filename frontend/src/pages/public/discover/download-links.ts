import { normalizeLocale } from '@/lib/localeStorage';

/**
 * 客户端下载链接（官网下载区的唯一数据源）。
 * 发版脚本 scripts/app-release/publish.mjs 按 key 名回填新版本地址，
 * 请勿改动 key 名、引号与冒号格式。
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
 * App Store 落点：苹果网页版按访客 IP 强制 storefront，
 * 裸链接 /app/id… 从国内 IP 会被甩到 /cn/iphone/today，须显式带区：
 * 中文 → /cn/ 商店页；iOS 设备 → itms-apps 深链直开 App Store；其余用裸链由苹果按 IP 分流。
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

/** 手机扫码落点：官网发现页下载区（绝对 URL，避免局域网 origin 扫不开） */
export function getMobileDownloadPageUrl(): string {
  const raw = (import.meta.env.VITE_PUBLIC_WEB_ORIGIN || DEFAULT_PUBLIC_WEB_ORIGIN).trim();
  const origin = raw.replace(/\/+$/, '') || DEFAULT_PUBLIC_WEB_ORIGIN;
  return `${origin}/discover#download`;
}
