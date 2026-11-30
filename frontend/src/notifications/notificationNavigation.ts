import type { NavigateFunction } from 'react-router-dom';
import { useNotificationPopoverStore } from '@/stores/notificationPopoverStore';

let navigateFn: NavigateFunction | null = null;

export function registerNotificationNavigate(fn: NavigateFunction): void {
  navigateFn = fn;
}

export function unregisterNotificationNavigate(): void {
  navigateFn = null;
}

export function notificationDetailPath(notificationId: string): string {
  return `/app/notifications/${encodeURIComponent(notificationId)}`;
}

/** Open notification popover from non-React context (system notification click, etc.) */
export function navigateToNotificationDetail(notificationId: string): void {
  const id = notificationId.trim();
  if (!id) {
    useNotificationPopoverStore.getState().openInbox();
    return;
  }
  useNotificationPopoverStore.getState().openInbox(id);
  if (navigateFn) {
    navigateFn('/app/home');
    return;
  }
  if (typeof window !== 'undefined') {
    window.location.assign('/app/home');
  }
}

export function openNotificationInbox(): void {
  useNotificationPopoverStore.getState().openInbox();
}
