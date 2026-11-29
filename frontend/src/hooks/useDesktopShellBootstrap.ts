import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { isTauri } from '@/lib/platform';
import { isPublicLandingPath } from '@/lib/publicLandingPath';
import { useAuthStore } from '@/stores/authStore';

/**
 * 桌面壳层启动：默认注册开机自启；从安全存储恢复登录态并连接通知。
 * 静默进托盘由 Rust 在 `--autostart` 启动参数时处理。
 */
export function useDesktopShellBootstrap(): void {
  const navigate = useNavigate();

  useEffect(() => {
    if (!isTauri()) return;
    let cancelled = false;

    void (async () => {
      try {
        const { ensureDesktopAutostartDefault } = await import('@/desktop/tauriBridge');
        await ensureDesktopAutostartDefault();
        if (cancelled) return;

        const { restoreDesktopAuthSession } = await import('@/desktop/desktopAuthRestore');
        const restored = await restoreDesktopAuthSession();
        if (cancelled) return;

        const token = useAuthStore.getState().token;
        if (token) {
          // 安全存储恢复后：若仍停在官网落地路径，进工作台（覆盖仅 secure 有会话的冷启动）
          if (restored && isPublicLandingPath(window.location.pathname)) {
            navigate('/app/home', { replace: true });
          }
          const { notificationRuntime } = await import('@/notifications/notificationRuntime');
          await notificationRuntime.start();
        }
      } catch {
        /* 桌面桥接不可用时忽略 */
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [navigate]);
}