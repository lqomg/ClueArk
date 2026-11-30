import { useEffect } from 'react';
import { useThemeStore } from '@/stores/themeStore';
import { getSystemScheme } from '@/lib/themeStorage';

/** 监听系统浅色/深色变化；已解析主题由 themeStore 写入 document。 */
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
