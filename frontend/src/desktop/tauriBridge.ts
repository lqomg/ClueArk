/**
 * 桌面端 Tauri 能力桥接。
 *
 * 仅由 `notificationRuntime` 等在 `isTauri()` 为 true 时**动态 import**，
 * Web 主包不会静态依赖本模块。
 *
 * Tauri API 使用字面量路径的动态 import（由 Vite 预构建），
 * 勿用「变量 + @vite-ignore」——WebView 运行时无法把包名解析成 URL。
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
 * 桌面端是否处于用户可交互的前台：窗口可见且聚焦。
 * 缩到托盘时 isVisible=false，即使 visibilityState 仍为 visible 也视为后台。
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

/** 主窗口是否可见（含被其它窗口遮挡但未隐藏到托盘） */
export async function isDesktopMainWindowVisible(): Promise<boolean> {
  if (!isTauri()) return true;
  try {
    const { getCurrentWindow } = await loadWindow();
    return await getCurrentWindow().isVisible();
  } catch {
    return true;
  }
}

/** dev / 无 .app bundle 时为 false；结果缓存避免重复 invoke */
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

/** Tauri 插件通知 id（32 位整数）→ 业务 notificationId */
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

/** 将主窗口显示并聚焦到最前（系统通知点击、托盘恢复等） */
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
        /* 部分平台无 unminimize */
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
 * 注册通知点击回调：
 * - Windows：Rust notify-rust → `desktop-notification-activated` 事件
 * - 移动端插件：`onAction`（桌面端通常不触发）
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
      /* 插件 onAction 不可用时忽略 */
    }
  } else if (actionUnlisten) {
    unsubs.push(actionUnlisten);
  }

  if (unsubs.length === 0) return null;
  return () => {
    for (const fn of unsubs) fn();
  };
}

/** WebView Toast：带 onclick；macOS / dev 回退用 */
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

/** Tauri 插件 / Rust Toast */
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
 * 拉取桌面端稳定设备信息。deviceId 由 Rust 侧持久化生成（见 src-tauri/src/lib.rs）。
 */
export async function getDesktopDeviceInfo(): Promise<DesktopDeviceInfo | null> {
  if (!isTauri()) return null;
  const { invoke } = await loadCore();
  return invoke<DesktopDeviceInfo>('get_desktop_device_info');
}

/** 当前桌面端原生通知权限（Rust UNUserNotificationCenter / Windows 默认可用） */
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

/** 当前 WebView Notification 权限（fallback） */
export function getDesktopNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

/**
 * 登录后尽早申请系统通知权限（macOS / Windows）。
 * 优先走 Rust `UNUserNotificationCenter`；失败时回退 WebView API。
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
 * 弹出系统通知；点击后聚焦窗口并打开 `/app/notifications/:id`。
 * Windows：优先 Tauri 插件（WinRT，应用名与 onAction 更可靠）；macOS：优先 WebView onclick。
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

/** 用户偏好：未设置时默认开启开机自启 */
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

/** 更新开机自启偏好并同步到系统启动项 */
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
 * 应用启动时按偏好注册系统开机自启（默认开启）。
 * 与 `--autostart` 静默进托盘配合：仅 OS 拉起时隐藏主窗口。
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

/** 设置开机自启状态（不写入偏好，供内部或迁移使用）。 */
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
    // 更新托盘 tooltip；有未读时显示托盘红点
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

/** 托盘图标持续闪动，直到用户再次打开/聚焦应用（与 clearDesktopUserAttention 配对） */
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

/** 同步系统标题栏/窗口装饰；`null` 表示跟随 OS。 */
export async function setDesktopWindowTheme(
  theme: 'light' | 'dark' | null,
): Promise<void> {
  if (!isTauri()) return;
  try {
    const { getCurrentWindow } = await loadWindow();
    await getCurrentWindow().setTheme(theme);
  } catch {
    /* 旧壳或权限不足时忽略 */
  }
}
