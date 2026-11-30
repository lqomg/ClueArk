/**
 * 通知运行时：Web 与 Desktop 共用入口。
 *
 * 职责：
 * - 启动时连接 WebSocket（带 JWT 鉴权）
 * - 收到 notification.created → 刷新未读数 + 触发列表刷新事件
 * - Web：应用内 NotificationAlert 卡片 + 浏览器原生通知（需授权，仅后台标签页）
 * - Desktop：始终入队应用内浮层（后台/重放延长保留）；系统 Toast（WebView 优先，插件回退）；
 *   后台或运营「重放实时」时任务栏/Dock 持续闪烁 + 托盘图标闪动，直至用户再次打开应用
 * - 登出时停止连接、清理监听
 *
 * 页面组件不直接 import 本模块；由 authStore / 启动流程调用 start/stop。
 * 页面通过 `notificationEvents` 订阅「有新通知」事件以即时刷新列表。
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
/** 避免 focus 连发时重复弹权限申请 */
let permissionRequestInFlight = false;

const DEFAULT_ALERT_TTL_MS = 12_000;
/** 后台 / 重放实时：用户可能稍后才打开窗口，延长浮层保留时间 */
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
    /* 桥接不可用时忽略 */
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
      /* 单个监听器异常不影响其它 */
    }
  }
}

async function deliverDesktopNotification(payload: NotificationCreatedPayload): Promise<void> {
  const bridge = await import('@/desktop/tauriBridge');
  const inForeground = await bridge.isDesktopAppInForeground();
  const forceBackgroundUx = payload.replayed === true;
  const useBackgroundUx = !inForeground || forceBackgroundUx;

  // 桌面端始终入队应用内浮层；藏托盘时用户打开后仍能看到（后台场景延长 TTL）
  const alertTtlMs = useBackgroundUx ? BACKGROUND_ALERT_TTL_MS : DEFAULT_ALERT_TTL_MS;
  pushNotificationAlert(payload, alertTtlMs);

  // 桌面端始终尝试系统 Toast（前台也会弹，便于 Windows 通知中心留存）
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
      /* 桌面桥接不可用时降级为未读刷新 */
    }
    return;
  }

  pushNotificationAlert(payload);
  showWebBrowserNotification(payload);
}

/**
 * 启动补偿：连接成功后拉取未读数与最近未读列表，
 * 保证桌面端关机期间错过的通知在启动后能被未读角标与列表反映出来。
 */
async function syncUnreadOnConnect(): Promise<void> {
  void useNotificationUnreadStore.getState().refresh();
  try {
    await listUnreadNotifications(20);
  } catch {
    /* 拉取失败不阻塞连接 */
  }
}

/**
 * 桌面端窗口聚焦：补申请通知权限 + 清除任务栏/Dock 闪烁与托盘闪动。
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
    /* 桥接不可用时忽略 */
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
        /* socket.io 自动重连 */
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
 * 应用根使用的 Hook：监听 token 变化，自动 start/stop 通知运行时。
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
