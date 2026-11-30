import { create } from 'zustand';
import { isTauri } from '@/lib/platform';
import {
  applyDocumentTheme,
  writeThemePreference,
  type ResolvedThemeMode,
  type ThemePreference,
} from '@/lib/themeStorage';

export type { ResolvedThemeMode, ThemePreference };

type ThemeState = {
  preference: ThemePreference;
  resolvedMode: ResolvedThemeMode;
  setPreference: (preference: ThemePreference) => void;
  syncSystemScheme: (scheme: ResolvedThemeMode) => void;
};

function syncNativeWindowTheme(preference: ThemePreference, mode: ResolvedThemeMode): void {
  if (!isTauri()) return;
  void import('@/desktop/tauriBridge')
    .then((m) => m.setDesktopWindowTheme(preference === 'system' ? null : mode))
    .catch(() => {
      /* Web or legacy shell without setTheme */
    });
}

function applyTheme() {
  writeThemePreference('light');
  applyDocumentTheme('light');
  syncNativeWindowTheme('light', 'light');
  return { preference: 'light' as ThemePreference, resolvedMode: 'light' as ResolvedThemeMode };
}

const initial = applyTheme();

export const useThemeStore = create<ThemeState>((set) => ({
  ...initial,
  setPreference: (_preference) => {
    set(applyTheme());
  },
  syncSystemScheme: (_scheme) => {
    set(applyTheme());
  },
}));
