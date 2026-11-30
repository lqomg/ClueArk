import { isTauri } from '@/lib/platform';

function isHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/** 在系统默认浏览器中打开 http(s) 链接；Web 端等价于 window.open。 */
export async function openExternalUrl(url: string): Promise<boolean> {
  const trimmed = url.trim();
  if (!trimmed || !isHttpUrl(trimmed)) return false;

  if (isTauri()) {
    try {
      const { openUrl } = await import('@tauri-apps/plugin-opener');
      await openUrl(trimmed);
      return true;
    } catch (e) {
      console.warn('[openExternalUrl] tauri opener failed', e);
      return false;
    }
  }

  window.open(trimmed, '_blank', 'noopener,noreferrer');
  return true;
}

/**
 * 桌面端拦截 WebView 内对外部 http(s) 链接的点击，改由系统浏览器打开。
 * 只 preventDefault，不 stopPropagation，以便锚点自身的 onClick 仍能执行。
 */
export function shouldInterceptExternalLink(anchor: HTMLAnchorElement): string | null {
  const href = anchor.getAttribute('href')?.trim();
  if (!href) return null;
  if (isHttpUrl(href)) return href;
  return null;
}
