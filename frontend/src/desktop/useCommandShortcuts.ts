import { useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { registerCommand, matchCommandChord, getCommands } from '@/desktop/commandRegistry';
import { useWorkspaceLayoutStore } from '@/stores/workspaceLayoutStore';
import { useCommandPaletteStore } from '@/desktop/commandPaletteStore';
import { useNotificationPopoverStore } from '@/stores/notificationPopoverStore';

/** Register desktop global commands and key bindings */
export function useCommandShortcuts(enabled: boolean): void {
  const navigate = useNavigate();
  const toggleNav = useWorkspaceLayoutStore((s) => s.toggleNavCollapsed);
  const togglePalette = useCommandPaletteStore((s) => s.toggle);

  const registrations = useMemo(
    () => [
      {
        id: 'palette.toggle' as const,
        labelKey: 'workspace.cmd.palette',
        shortcutLabel: 'Ctrl+K',
        chord: { key: 'k', mod: true },
        run: () => togglePalette(),
      },
      {
        id: 'nav.home' as const,
        labelKey: 'nav.home',
        shortcutLabel: 'G H',
        run: () => navigate('/app/home'),
      },
      {
        id: 'nav.notifications' as const,
        labelKey: 'nav.notifications',
        shortcutLabel: 'G N',
        run: () => useNotificationPopoverStore.getState().toggle(),
      },
      {
        id: 'nav.me' as const,
        labelKey: 'nav.profile',
        run: () => navigate('/app/me'),
      },
      {
        id: 'workspace.toggleNav' as const,
        labelKey: 'workspace.collapseNav',
        shortcutLabel: 'Ctrl+B',
        chord: { key: 'b', mod: true },
        run: () => toggleNav(),
      },
    ],
    [navigate, toggleNav, togglePalette],
  );

  useEffect(() => {
    if (!enabled) return;
    const unsubs = registrations.map((cmd) => registerCommand(cmd));
    return () => {
      for (const u of unsubs) u();
    };
  }, [enabled, registrations]);

  useEffect(() => {
    if (!enabled) return;

    let pendingG = false;
    let gTimer: number | undefined;

    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const typing =
        tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable;

      if (!typing) {
        for (const cmd of getCommands()) {
          if (cmd.chord && matchCommandChord(e, cmd)) {
            e.preventDefault();
            cmd.run();
            pendingG = false;
            return;
          }
        }
      }

      if (typing) return;

      if (pendingG) {
        pendingG = false;
        if (gTimer) window.clearTimeout(gTimer);
        const map: Record<string, () => void> = {
          h: () => navigate('/app/home'),
          n: () => useNotificationPopoverStore.getState().toggle(),
        };
        const fn = map[e.key.toLowerCase()];
        if (fn) {
          e.preventDefault();
          fn();
        }
        return;
      }

      if (e.key.toLowerCase() === 'g' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        pendingG = true;
        gTimer = window.setTimeout(() => {
          pendingG = false;
        }, 800);
      }
    };

    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (gTimer) window.clearTimeout(gTimer);
    };
  }, [enabled, navigate]);
}
