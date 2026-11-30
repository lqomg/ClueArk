/**
 * Notification runtime: shared entry for web and desktop.
 *
 * Responsibilities:
 * - Connect WebSocket on start (JWT auth)
 * - On notification.created → refresh unread count + emit list refresh
 * - Web: in-app NotificationAlert card + browser native notification (permission; background tab only)
 * - Desktop: always enqueue in-app overlay (longer TTL when background/replay); system toast (WebView first, plugin fallback);
 *   taskbar/Dock flash + tray icon flash when background or ops replay until user focuses the app
 * - On logout: stop connection and clear listeners
 *
 * Page components do not import this module; authStore / bootstrap calls start/stop.
 * Pages subscribe via `notificationEvents` for instant list refresh.
 */
import { getNotificationSocket, type NotificationCreatedPayload } from '@/realtime/notificationSocket';
import { useAuthStore } from '@/stores/authStore';
import { useNotificationUnreadStore } from '@/stores/notificationUnreadStore';
import { isTauri } from '@/lib/platform';
import { registerDevice, heartbeatDevice } from '@/api/devices';
import { listUnreadNotifications } from '@/api/notifications';
import { pushNotificationAlert, useNotificationAlertStore } from '@/stores/notificationAlertStore';
import {
  ensureWebNotificationPermission,
  showWebBrowserNotification,
} from '@/notifications/webNotification';
import { useEffect } from 'react';

type NotificationEventListener = (payload: NotificationCreatedPayload) => void;

const listeners = new Set<NotificationEventListener>();
let started = false;
let desktopActionUnlisten: (() => void) | null = null;
let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let currentDeviceId: string | null = null;
let windowFocusHandler: (() => void) | null = null;
let visibilityHandler: (() => void) | null = null;
/** Avoid duplicate permission prompts on repeated focus events */
let permissionRequestInFlight = false;

const DEFAULT_ALERT_TTL_MS = 12_000;
/** Background / replay: user may open later; extend overlay TTL */
const BACKGROUND_ALERT_TTL_MS = 5 * 60 * 1000;

async function requestDesktopNotificationPermissionIfNeeded(): Promise<void> {
  if (!isTauri()) return;
  if (!useAuthStore.getState().token) return;
  if (permissionRequestInFlight) return;
  permissionRequestInFlight = true;
  try {
    const { ensureDesktopNotificationPermission } = await import('@/desktop/tauriBridge');
    await ensureDesktopNotificationPermission();
  } catch {
    /* Ignore when bridge is unavailable */
  } finally {
    permissionRequestInFlight = false;
  }
}

async function requestNotificationPermissionIfNeeded(): Promise<void> {
  if (!useAuthStore.getState().token) return;
  if (isTauri()) {
    await requestDesktopNotificationPermissionIfNeeded();
    return;
  }
  await ensureWebNotificationPermission();
}

function emitToListeners(payload: NotificationCreatedPayload): void {
  for (const fn of listeners) {
    try {
      fn(payload);
    } catch {
      /* One listener failure must not affect others */
    }
  }
}

async function deliverDesktopNotification(payload: NotificationCreatedPayload): Promise<void> {
  const bridge = await import('@/desktop/tauriBridge');
  const inForeground = await bridge.isDesktopAppInForeground();
  const forceBackgroundUx = payload.replayed === true;
  const useBackgroundUx = !inForeground || forceBackgroundUx;

  // Desktop: always enqueue in-app overlay; user still sees it after opening from tray (longer TTL in background)
  const alertTtlMs = useBackgroundUx ? BACKGROUND_ALERT_TTL_MS : DEFAULT_ALERT_TTL_MS;
  pushNotificationAlert(payload, alertTtlMs);

  // Desktop: always try system toast (foreground too, for Windows Action Center retention)
  void bridge.showDesktopNotification({
    title: payload.title,
    body: payload.body,
    notificationId: payload.notificationId,
  });

  if (useBackgroundUx) {
    void bridge.requestDesktopUserAttention();
    const unread = useNotificationUnreadStore.getState().count;
    void bridge.flashDesktopTray(unread > 0 ? unread : 1);
  }
}

async function handleCreated(payload: NotificationCreatedPayload): Promise<void> {
  await useNotificationUnreadStore.getState().refresh();
  emitToListeners(payload);

  if (isTauri()) {
    try {
      await deliverDesktopNotification(payload);
    } catch {
      /* Fall back to unread refresh when desktop bridge unavailable */
    }
    return;
  }

  pushNotificationAlert(payload);
  showWebBrowserNotification(payload);
}

/**
 * Startup catch-up: after connect, fetch unread count and recent unread list
 * so desktop notifications missed while powered off appear in badge and list.
 */
async function syncUnreadOnConnect(): Promise<void> {
  void useNotificationUnreadStore.getState().refresh();
  try {
    await listUnreadNotifications(20);
  } catch {
    /* Fetch failure must not block connection */
  }
}

/**
 * Desktop window focus: re-request notification permission + clear taskbar/Dock flash and tray animation.
 */
function wireWindowFocusNavigation(): void {
  if (typeof window === 'undefined') return;
  if (windowFocusHandler) return;
  windowFocusHandler = () => {
    void requestNotificationPermissionIfNeeded();
    if (!isTauri()) return;
    void import('@/desktop/tauriBridge')
      .then(({ clearDesktopUserAttention }) => clearDesktopUserAttention())
      .catch(() => {});
  };
  window.addEventListener('focus', windowFocusHandler);
  visibilityHandler = () => {
    if (document.visibilityState === 'visible') {
      void requestNotificationPermissionIfNeeded();
      if (isTauri()) {
        void import('@/desktop/tauriBridge')
          .then(({ clearDesktopUserAttention }) => clearDesktopUserAttention())
          .catch(() => {});
      }
    }
  };
  document.addEventListener('visibilitychange', visibilityHandler);
}

async function registerCurrentDevice(): Promise<void> {
  if (!isTauri()) {
    return;
  }
  try {
    const { getDesktopDeviceInfo } = await import('@/desktop/tauriBridge');
    const info = await getDesktopDeviceInfo();
    if (!info?.deviceId) {
      console.warn('[notificationRuntime] getDesktopDeviceInfo returned empty deviceId', info);
      return;
    }
    currentDeviceId = info.deviceId;
    await registerDevice({
      deviceId: info.deviceId,
      platform: info.platform,
      channel: 'desktop_ws',
      appVersion: info.appVersion,
      osVersion: info.osVersion,
      notificationEnabled: true,
    });
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    heartbeatTimer = setInterval(() => {
      if (currentDeviceId) void heartbeatDevice(currentDeviceId).catch(() => {});
    }, 5 * 60 * 1000);
  } catch (e) {
    console.warn('[notificationRuntime] registerCurrentDevice failed', e);
  }
}

async function wireDesktopNotificationActions(): Promise<void> {
  if (!isTauri()) return;
  try {
    const { wireDesktopNotificationActions: wire } = await import('@/desktop/tauriBridge');
    const unlisten = await wire();
    desktopActionUnlisten = unlisten;
  } catch {
    /* Ignore when bridge is unavailable */
  }
}

export const notificationRuntime = {
  isStarted(): boolean {
    return started;
  },

  async start(): Promise<void> {
    const token = useAuthStore.getState().token;
    if (!token) return;

    void requestNotificationPermissionIfNeeded();

    if (started) return;
    started = true;

    getNotificationSocket().start({
      onCreated: (payload) => void handleCreated(payload),
      onConnect: () => {
        void syncUnreadOnConnect();
      },
      onDisconnect: () => {
        /* socket.io auto-reconnect */
      },
    });

    void registerCurrentDevice();
    void wireDesktopNotificationActions();
    wireWindowFocusNavigation();
  },

  stop(): void {
    if (!started) return;
    started = false;
    getNotificationSocket().stop();
    if (desktopActionUnlisten) {
      desktopActionUnlisten();
      desktopActionUnlisten = null;
    }
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    if (windowFocusHandler && typeof window !== 'undefined') {
      window.removeEventListener('focus', windowFocusHandler);
      windowFocusHandler = null;
    }
    if (visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', visibilityHandler);
      visibilityHandler = null;
    }
    currentDeviceId = null;
    listeners.clear();
    useNotificationAlertStore.getState().dismissAll();
    if (isTauri()) {
      void import('@/desktop/tauriBridge')
        .then(({ clearDesktopUserAttention }) => clearDesktopUserAttention())
        .catch(() => {});
    }
  },

  subscribe(fn: NotificationEventListener): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};

/**
 * App-root hook: watch token changes and auto start/stop notification runtime.
 */
export function useNotificationRuntimeBootstrap(): void {
  const token = useAuthStore((s) => s.token);
  useEffect(() => {
    if (!token) {
      notificationRuntime.stop();
      return;
    }
    void requestNotificationPermissionIfNeeded();
    void notificationRuntime.start();
    return () => {
      notificationRuntime.stop();
    };
  }, [token]);
}
