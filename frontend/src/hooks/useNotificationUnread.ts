import { useCallback, useEffect } from 'react';
import { useAuthStore } from '@/stores/authStore';
import { useNotificationUnreadStore } from '@/stores/notificationUnreadStore';
import { notificationRuntime } from '@/notifications/notificationRuntime';
import { isTauri } from '@/lib/platform';

export function useNotificationUnread(pollMs = 60_000) {
  const token = useAuthStore((s) => s.token);
  const count = useNotificationUnreadStore((s) => s.count);
  const refreshFromStore = useNotificationUnreadStore((s) => s.refresh);

  const refresh = useCallback(async () => {
    await refreshFromStore();
  }, [refreshFromStore]);

  useEffect(() => {
    void refresh();
    if (!token) return;
    // WebSocket 实时事件触发即时刷新；轮询作为兜底（断线时仍能更新）
    const unsubscribe = notificationRuntime.subscribe(() => void refresh());
    let t: ReturnType<typeof setInterval> | null = null;
    if (pollMs > 0) {
      t = setInterval(() => void refresh(), pollMs);
    }
    return () => {
      unsubscribe();
      if (t) clearInterval(t);
    };
  }, [refresh, token, pollMs]);

  useEffect(() => {
    if (!isTauri()) return;
    const safeCount = Math.max(0, count);
    void import('@/desktop/tauriBridge')
      .then(({ setDesktopUnreadBadge }) => setDesktopUnreadBadge(safeCount))
      .catch(() => {});
  }, [count]);

  return { count, refresh };
}
