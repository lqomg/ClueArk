/**
 * 运行平台检测。
 *
 * Tauri 2 在 desktop 端会注入 `window.__TAURI_INTERNALS__`；
 * 用此判断当前是否运行在桌面壳中，避免 Web 构建引入 Tauri 依赖。
 */
export function isTauri(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    '__TAURI_INTERNALS__' in window ||
    '__TAURI__' in window ||
    (typeof (window as unknown as { isTauri?: boolean }).isTauri === 'boolean' &&
      (window as unknown as { isTauri: boolean }).isTauri === true)
  );
}

export type RuntimePlatform =
  | 'web'
  | 'desktop-macos'
  | 'desktop-windows'
  | 'mobile-ios'
  | 'mobile-android'
  | 'unknown';

/**
 * 粗略推断运行平台，用于设备注册时上报 `platform`。
 * 桌面端的具体平台以 Tauri 命令 `get_desktop_device_info` 为准；
 * 这里仅作 Web / 兜底判断。勿把 isTauri() 直接当作「仅桌面」。
 */
export function detectPlatform(): RuntimePlatform {
  if (!isTauri()) {
    if (typeof navigator === 'undefined') return 'web';
    const ua = navigator.userAgent.toLowerCase();
    if (ua.includes('android')) return 'mobile-android';
    if (ua.includes('iphone') || ua.includes('ipad')) return 'mobile-ios';
    return 'web';
  }
  if (typeof navigator === 'undefined') return 'unknown';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('mac os') || ua.includes('darwin')) return 'desktop-macos';
  if (ua.includes('windows')) return 'desktop-windows';
  if (ua.includes('android')) return 'mobile-android';
  if (ua.includes('iphone') || ua.includes('ipad')) return 'mobile-ios';
  return 'unknown';
}

/** 是否运行在桌面原生壳（Windows / macOS Tauri） */
export function isDesktopNative(): boolean {
  const p = detectPlatform();
  return p === 'desktop-macos' || p === 'desktop-windows';
}

/**
 * 推断设备 channel：桌面端用 desktop_ws，Web 端用 web_ws。
 */
export function detectChannel(): 'desktop_ws' | 'web_ws' {
  return isTauri() ? 'desktop_ws' : 'web_ws';
}
