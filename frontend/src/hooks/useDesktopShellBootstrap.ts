import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { isTauri } from '@/lib/platform';
import { isPublicLandingPath } from '@/lib/publicLandingPath';
import { useAuthStore } from '@/stores/authStore';

/**
 * Desktop shell bootstrap: default autostart; restore auth from secure storage and connect notifications.
 * Silent tray handled in Rust when launched with `--autostart`.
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
          // After secure restore: if still on marketing landing path, go to workspace (secure-only session cold start)
          if (restored && isPublicLandingPath(window.location.pathname)) {
            navigate('/app/home', { replace: true });
          }
          const { notificationRuntime } = await import('@/notifications/notificationRuntime');
          await notificationRuntime.start();
        }
      } catch {
        /* Ignore when desktop bridge unavailable */
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [navigate]);
}
