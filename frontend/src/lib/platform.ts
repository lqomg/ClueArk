/**
 * Runtime platform detection.
 *
 * Tauri 2 injects `window.__TAURI_INTERNALS__` on desktop;
 * use this to detect the desktop shell and keep the web build free of Tauri deps.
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
 * Coarse runtime platform for device registration `platform` field.
 * Desktop OS is authoritative via Tauri `get_desktop_device_info`;
 * this is web/fallback only. Do not treat isTauri() as desktop-only.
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

/** Whether running in the desktop native shell (Windows / macOS Tauri) */
export function isDesktopNative(): boolean {
  const p = detectPlatform();
  return p === 'desktop-macos' || p === 'desktop-windows';
}

/**
 * Device channel: desktop_ws on desktop, web_ws on web.
 */
export function detectChannel(): 'desktop_ws' | 'web_ws' {
  return isTauri() ? 'desktop_ws' : 'web_ws';
}
