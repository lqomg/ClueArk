import type { NotificationCreatedPayload } from '@/realtime/notificationSocket';
import { isTauri } from '@/lib/platform';
import { navigateToNotificationDetail } from '@/notifications/notificationNavigation';

export type WebNotificationPermission = NotificationPermission | 'unsupported';

export function getWebNotificationPermission(): WebNotificationPermission {
  if (isTauri() || typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

/** 登录后尽早申请浏览器系统通知权限（仅 Web）。 */
export async function ensureWebNotificationPermission(): Promise<boolean> {
  if (isTauri()) return false;
  if (typeof window === 'undefined' || !('Notification' in window)) return false;

  const current = Notification.permission;
  if (current === 'granted') return true;
  if (current === 'denied') return false;

  try {
    const result = await Notification.requestPermission();
    return result === 'granted';
  } catch {
    return false;
  }
}

function openNotificationFromBrowser(notificationId: string): void {
  if (typeof window === 'undefined') return;
  if (
    window.location.pathname.startsWith('/login') ||
    (window.location.pathname === '/' &&
      new URLSearchParams(window.location.search).get('auth') === 'login')
  ) {
    window.location.assign(`/app/notifications/${encodeURIComponent(notificationId)}`);
    return;
  }
  navigateToNotificationDetail(notificationId);
}

/**
 * 标签页在后台时弹出浏览器原生通知（需用户已授权）。
 * 前台由应用内 NotificationAlert 承担，避免重复打扰。
 */
export function showWebBrowserNotification(payload: NotificationCreatedPayload): boolean {
  if (isTauri()) return false;
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') return false;
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  try {
    const n = new Notification(payload.title, {
      body: payload.body,
      tag: payload.notificationId,
      silent: false,
    });
    n.onclick = () => {
      window.focus();
      n.close();
      openNotificationFromBrowser(payload.notificationId);
    };
    return true;
  } catch {
    return false;
  }
}
