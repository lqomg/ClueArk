/**
 * Desktop Tauri capability bridge.
 *
 * Dynamically imported only when `isTauri()` is true (e.g. notificationRuntime);
 * the web bundle does not statically depend on this module.
 *
 * Tauri APIs use dynamic import with literal paths (Vite pre-bundles them).
 * Do not use variable + @vite-ignore — the WebView runtime cannot resolve package names to URLs.
 */
import { isTauri } from '@/lib/platform';
import { navigateToNotificationDetail } from '@/notifications/notificationNavigation';

export type DesktopDeviceInfo = {
  deviceId: string;
  platform: 'macos' | 'windows';
  appVersion: string;
  osVersion: string;
};

async function loadCore() {
  return import('@tauri-apps/api/core');
}

async function loadNotificationPlugin() {
  return import('@tauri-apps/plugin-notification');
}

async function loadAutostartPlugin() {
  return import('@tauri-apps/plugin-autostart');
}

async function loadStorePlugin() {
  return import('@tauri-apps/plugin-store');
}

async function loadWindow() {
  return import('@tauri-apps/api/window');
}

/**
 * Whether the desktop app is in an interactive foreground: window visible and focused.
 * When minimized to tray, isVisible=false counts as background even if visibilityState is visible.
 */
export async function isDesktopAppInForeground(): Promise<boolean> {
  if (!isTauri()) {
    return typeof document !== 'undefined' && document.visibilityState === 'visible';
  }
  try {
    const { getCurrentWindow } = await loadWindow();
    const win = getCurrentWindow();
    const [visible, focused] = await Promise.all([win.isVisible(), win.isFocused()]);
    return visible && focused;
  } catch {
    return typeof document !== 'undefined' && document.visibilityState === 'visible';
  }
}

/** Whether the main window is visible (may be occluded but not hidden to tray) */
export async function isDesktopMainWindowVisible(): Promise<boolean> {
  if (!isTauri()) return true;
  try {
    const { getCurrentWindow } = await loadWindow();
    return await getCurrentWindow().isVisible();
  } catch {
    return true;
  }
}

/** false in dev / without .app bundle; result cached to avoid repeat invoke */
let nativeNotificationAvailable: boolean | null = null;

async function isNativeNotificationAvailable(): Promise<boolean> {
  if (nativeNotificationAvailable !== null) return nativeNotificationAvailable;
  if (!isTauri()) {
    nativeNotificationAvailable = false;
    return false;
  }
  try {
    const { invoke } = await loadCore();
    nativeNotificationAvailable = await invoke<boolean>('is_desktop_native_notification_available');
  } catch {
    nativeNotificationAvailable = false;
  }
  return nativeNotificationAvailable;
}

/** Tauri plugin notification id (32-bit int) → business notificationId */
let nextNativeNotificationId = 1;
const nativeIdToNotificationId = new Map<number, string>();
let actionListenerReady = false;
let actionUnlisten: (() => void) | null = null;
let activatedUnlisten: (() => void) | null = null;

function rememberNotificationId(notificationId: string): number {
  const id = nextNativeNotificationId++;
  if (nextNativeNotificationId > 0x7fffffff) nextNativeNotificationId = 1;
  nativeIdToNotificationId.set(id, notificationId);
  if (nativeIdToNotificationId.size > 200) {
    const oldest = nativeIdToNotificationId.keys().next().value;
    if (oldest !== undefined) nativeIdToNotificationId.delete(oldest);
  }
  return id;
}

let cachedDesktopPlatform: DesktopDeviceInfo['platform'] | null = null;

async function getDesktopPlatform(): Promise<DesktopDeviceInfo['platform'] | null> {
  if (cachedDesktopPlatform) return cachedDesktopPlatform;
  const info = await getDesktopDeviceInfo();
  if (info?.platform === 'macos' || info?.platform === 'windows') {
    cachedDesktopPlatform = info.platform;
  }
  return cachedDesktopPlatform;
}

/** Show and focus the main window (notification click, tray restore, etc.) */
export async function focusDesktopMainWindow(): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    const { invoke } = await loadCore();
    await invoke('show_desktop_main_window');
    return true;
  } catch (e) {
    console.warn('[tauriBridge] show_desktop_main_window failed, fallback to WebView API', e);
    try {
      const { getCurrentWindow } = await loadWindow();
      const win = getCurrentWindow();
      await win.show();
      try {
        await win.unminimize();
      } catch {
        /* unminimize unavailable on some platforms */
      }
      await win.setFocus();
      return true;
    } catch (fallbackError) {
      console.warn('[tauriBridge] focusDesktopMainWindow failed', fallbackError);
      return false;
    }
  }
}

async function activateNotificationDetail(notificationId: string): Promise<void> {
  await focusDesktopMainWindow();
  await clearDesktopUserAttention();
  navigateToNotificationDetail(notificationId);
}

/**
 * Register notification click handlers:
 * - Windows: Rust notify-rust → `desktop-notification-activated` event
 * - Mobile plugin: `onAction` (usually not fired on desktop)
 */
export async function wireDesktopNotificationActions(): Promise<(() => void) | null> {
  if (!isTauri()) return null;

  const unsubs: Array<() => void> = [];

  if (!activatedUnlisten) {
    try {
      const { listen } = await import('@tauri-apps/api/event');
      const unlisten = await listen<{ notificationId: string }>(
        'desktop-notification-activated',
        (event) => {
          const notificationId = event.payload?.notificationId;
          if (notificationId) {
            void activateNotificationDetail(notificationId);
          }
        },
      );
      activatedUnlisten = () => {
        void unlisten();
        activatedUnlisten = null;
      };
      unsubs.push(activatedUnlisten);
    } catch (e) {
      console.warn('[tauriBridge] wire desktop-notification-activated failed', e);
    }
  } else {
    unsubs.push(activatedUnlisten);
  }

  if (!actionListenerReady) {
    try {
      const { onAction } = await loadNotificationPlugin();
      const unlisten = await onAction((notification) => {
        const fromExtra =
          typeof notification.extra?.notificationId === 'string'
            ? notification.extra.notificationId
            : undefined;
        const fromMap =
          typeof notification.id === 'number'
            ? nativeIdToNotificationId.get(notification.id)
            : undefined;
        const notificationId = fromExtra ?? fromMap;
        if (notificationId) {
          void activateNotificationDetail(notificationId);
        } else {
          void focusDesktopMainWindow();
        }
      });
      actionListenerReady = true;
      const pluginUnsub = () => {
        actionListenerReady = false;
        actionUnlisten = null;
        void unlisten.unregister();
      };
      actionUnlisten = pluginUnsub;
      unsubs.push(pluginUnsub);
    } catch {
      /* Ignore when plugin onAction is unavailable */
    }
  } else if (actionUnlisten) {
    unsubs.push(actionUnlisten);
  }

  if (unsubs.length === 0) return null;
  return () => {
    for (const fn of unsubs) fn();
  };
}

/** WebView toast with onclick; macOS / dev fallback */
function showWebViewNotification(payload: {
  title: string;
  body: string;
  notificationId: string;
}): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    rememberNotificationId(payload.notificationId);
    const n = new Notification(payload.title, {
      body: payload.body,
      tag: payload.notificationId,
    });
    n.onclick = () => {
      n.close();
      void activateNotificationDetail(payload.notificationId);
    };
    return true;
  } catch {
    return false;
  }
}

/** Tauri plugin / Rust toast */
async function showPluginNotification(payload: {
  title: string;
  body: string;
  notificationId: string;
}): Promise<boolean> {
  const platform = await getDesktopPlatform();
  if (platform === 'windows') {
    try {
      const { invoke } = await loadCore();
      await invoke('show_desktop_toast', {
        title: payload.title,
        body: payload.body,
        notificationId: payload.notificationId,
      });
      return true;
    } catch (e) {
      console.warn('[tauriBridge] show_desktop_toast failed', e);
      return false;
    }
  }

  try {
    const nativeId = rememberNotificationId(payload.notificationId);
    const { sendNotification } = await loadNotificationPlugin();
    await sendNotification({
      id: nativeId,
      title: payload.title,
      body: payload.body,
      extra: { notificationId: payload.notificationId },
      autoCancel: true,
    });
    return true;
  } catch (e) {
    console.warn('[tauriBridge] showPluginNotification failed', e);
    return false;
  }
}

async function showWebViewNotificationWithPermission(payload: {
  title: string;
  body: string;
  notificationId: string;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission === 'default') {
    try {
      await Notification.requestPermission();
    } catch {
      /* ignore */
    }
  }
  return Notification.permission === 'granted' && showWebViewNotification(payload);
}

/**
 * Fetch stable desktop device info. deviceId is persisted in Rust (see src-tauri/src/lib.rs).
 */
export async function getDesktopDeviceInfo(): Promise<DesktopDeviceInfo | null> {
  if (!isTauri()) return null;
  const { invoke } = await loadCore();
  return invoke<DesktopDeviceInfo>('get_desktop_device_info');
}

/** Current desktop native notification permission (Rust UNUserNotificationCenter / default on Windows) */
export async function getDesktopNotificationPermissionState(): Promise<
  'granted' | 'denied' | 'default' | 'unsupported'
> {
  if (!isTauri()) return 'unsupported';
  try {
    const { invoke } = await loadCore();
    const state = await invoke<string>('get_desktop_notification_permission_state');
    if (state === 'granted' || state === 'denied' || state === 'default') return state;
    return 'unsupported';
  } catch {
    return getDesktopNotificationPermission() === 'unsupported'
      ? 'unsupported'
      : (Notification.permission as 'granted' | 'denied' | 'default');
  }
}

/** Current WebView Notification permission (fallback) */
export function getDesktopNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

/**
 * Request system notification permission soon after login (macOS / Windows).
 * Prefer Rust `UNUserNotificationCenter`; fall back to WebView API on failure.
 */
export async function ensureDesktopNotificationPermission(): Promise<boolean> {
  if (!isTauri()) return false;

  if (await isNativeNotificationAvailable()) {
    try {
      const { invoke } = await loadCore();
      const state = await invoke<string>('get_desktop_notification_permission_state');
      if (state === 'granted') return true;
      if (state === 'denied') return false;
      if (state === 'default') {
        return invoke<boolean>('request_desktop_notification_permission');
      }
    } catch (e) {
      console.warn('[tauriBridge] native notification permission failed, fallback to WebView', e);
    }
  }

  if (typeof window === 'undefined' || !('Notification' in window)) return false;

  const current = Notification.permission;
  if (current === 'granted') return true;
  if (current === 'denied') return false;

  const result = await Notification.requestPermission();
  return result === 'granted';
}

/**
 * Show a system notification; click focuses the window and opens `/app/notifications/:id`.
 * Windows: prefer Tauri plugin (WinRT, app name and onAction more reliable); macOS: prefer WebView onclick.
 */
export async function showDesktopNotification(payload: {
  title: string;
  body: string;
  notificationId: string;
}): Promise<boolean> {
  if (!isTauri()) return false;

  void ensureDesktopNotificationPermission();

  const platform = await getDesktopPlatform();
  const preferPlugin = platform === 'windows';

  if (preferPlugin && (await showPluginNotification(payload))) {
    return true;
  }

  if (await showWebViewNotificationWithPermission(payload)) {
    return true;
  }

  if (!preferPlugin && (await showPluginNotification(payload))) {
    return true;
  }

  return false;
}

const DESKTOP_PREFS_STORE = 'clueark-desktop.dat';
const DESKTOP_AUTOSTART_PREF_KEY = 'autostart.enabled';

async function loadDesktopPrefsStore() {
  const { load } = await loadStorePlugin();
  return load(DESKTOP_PREFS_STORE, { autoSave: true, defaults: {} });
}

/** User preference: autostart enabled by default when unset */
export async function getDesktopAutostartPreference(): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    const store = await loadDesktopPrefsStore();
    const value = await store.get<boolean | null>(DESKTOP_AUTOSTART_PREF_KEY);
    return value ?? true;
  } catch {
    return true;
  }
}

/** Update autostart preference and sync to OS login items */
export async function setDesktopAutostartPreference(enabled: boolean): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    const mod = await loadAutostartPlugin();
    if (enabled) await mod.enable();
    else await mod.disable();
    const store = await loadDesktopPrefsStore();
    await store.set(DESKTOP_AUTOSTART_PREF_KEY, enabled);
    await store.save();
    return true;
  } catch (e) {
    console.warn('[tauriBridge] setDesktopAutostartPreference failed', e);
    return false;
  }
}

/**
 * Register OS autostart on app launch per preference (default on).
 * Works with `--autostart` silent tray: hide main window only when OS launches the app.
 */
export async function ensureDesktopAutostartDefault(): Promise<void> {
  if (!isTauri()) return;
  try {
    const store = await loadDesktopPrefsStore();
    const stored = await store.get<boolean | null>(DESKTOP_AUTOSTART_PREF_KEY);
    const enabled = stored ?? true;
    const mod = await loadAutostartPlugin();
    if (enabled) await mod.enable();
    else await mod.disable();
    if (stored === null || stored === undefined) {
      await store.set(DESKTOP_AUTOSTART_PREF_KEY, true);
      await store.save();
    }
  } catch (e) {
    console.warn('[tauriBridge] ensureDesktopAutostartDefault failed', e);
  }
}

/** Set autostart state without writing preference (internal / migration). */
export async function setDesktopAutostart(enabled: boolean): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    const mod = await loadAutostartPlugin();
    if (enabled) await mod.enable();
    else await mod.disable();
    return true;
  } catch (e) {
    console.warn('[tauriBridge] setDesktopAutostart failed', e);
    return false;
  }
}

export async function isDesktopAutostartEnabled(): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    const mod = await loadAutostartPlugin();
    return await mod.isEnabled();
  } catch {
    return false;
  }
}

export async function setDesktopUnreadBadge(count: number): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    const { invoke } = await loadCore();
    // Update tray tooltip; show tray badge when there are unread items
    await invoke('set_desktop_unread_badge', { count: Math.max(0, Math.trunc(count)) });
    return true;
  } catch (e) {
    console.warn('[tauriBridge] setDesktopUnreadBadge failed', e);
    return false;
  }
}

export async function requestDesktopUserAttention(): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    const { invoke } = await loadCore();
    await invoke('request_desktop_user_attention');
    return true;
  } catch (e) {
    console.warn('[tauriBridge] requestDesktopUserAttention failed', e);
    return false;
  }
}

export async function clearDesktopUserAttention(): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    const { invoke } = await loadCore();
    await invoke('clear_desktop_user_attention');
    const { useNotificationUnreadStore } = await import('@/stores/notificationUnreadStore');
    await setDesktopUnreadBadge(useNotificationUnreadStore.getState().count);
    return true;
  } catch (e) {
    console.warn('[tauriBridge] clearDesktopUserAttention failed', e);
    return false;
  }
}

/** Flash tray icon until user opens/focuses the app again (pairs with clearDesktopUserAttention) */
export async function flashDesktopTray(unreadCount: number): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    const { invoke } = await loadCore();
    await invoke('flash_desktop_tray', { unreadCount: Math.max(0, Math.trunc(unreadCount)) });
    return true;
  } catch (e) {
    console.warn('[tauriBridge] flashDesktopTray failed', e);
    return false;
  }
}

export async function secureStorageSet(key: string, value: string): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    const { load } = await loadStorePlugin();
    const store = await load('clueark-auth.dat', { autoSave: true, defaults: {} });
    await store.set(key, value);
    await store.save();
    return true;
  } catch {
    return false;
  }
}

export async function secureStorageGet(key: string): Promise<string | null> {
  if (!isTauri()) return null;
  try {
    const { load } = await loadStorePlugin();
    const store = await load('clueark-auth.dat', { autoSave: true, defaults: {} });
    const v = await store.get<string>(key);
    return v ?? null;
  } catch {
    return null;
  }
}

export async function secureStorageRemove(key: string): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    const { load } = await loadStorePlugin();
    const store = await load('clueark-auth.dat', { autoSave: true, defaults: {} });
    await store.delete(key);
    await store.save();
    return true;
  } catch {
    return false;
  }
}

/** Sync system title bar/window chrome; `null` follows OS. */
export async function setDesktopWindowTheme(
  theme: 'light' | 'dark' | null,
): Promise<void> {
  if (!isTauri()) return;
  try {
    const { getCurrentWindow } = await loadWindow();
    await getCurrentWindow().setTheme(theme);
  } catch {
    /* Ignore on legacy shell or insufficient permissions */
  }
}
