export const THEME_STORAGE_KEY = 'clueark_theme_preference';

export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedThemeMode = 'light' | 'dark';

const THEME_PREFERENCES: readonly ThemePreference[] = ['light', 'dark', 'system'];

export function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === 'string' && THEME_PREFERENCES.includes(value as ThemePreference);
}

export function getSystemScheme(): ResolvedThemeMode {
  return 'light';
}

export function resolveThemeMode(
  _preference: ThemePreference,
  _systemScheme: ResolvedThemeMode = getSystemScheme(),
): ResolvedThemeMode {
  return 'light';
}

export function readThemePreference(): ThemePreference {
  return 'light';
}

export function writeThemePreference(_preference: ThemePreference): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, 'light');
  } catch {
    /* quota / private mode */
  }
}

const THEME_COLOR: Record<ResolvedThemeMode, string> = {
  dark: '#1a120e',
  light: '#bdbab3',
};

export function applyDocumentTheme(mode: ResolvedThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = mode;
  root.style.colorScheme = mode;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', THEME_COLOR[mode]);
}
