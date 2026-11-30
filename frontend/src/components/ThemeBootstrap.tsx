import { useEffect } from 'react';
import { useThemeStore } from '@/stores/themeStore';
import { getSystemScheme } from '@/lib/themeStorage';

/** Watch system light/dark; themeStore writes resolved theme to document. */
export function ThemeBootstrap() {
  const syncSystemScheme = useThemeStore((s) => s.syncSystemScheme);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => syncSystemScheme(getSystemScheme());
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [syncSystemScheme]);

  return null;
}
