import { isTauri } from '@/lib/platform';

function isHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/** Open http(s) in system default browser; on web equivalent to window.open. */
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
 * Desktop: intercept external http(s) clicks in WebView and open in system browser.
 * preventDefault only, not stopPropagation, so anchor onClick still runs.
 */
export function shouldInterceptExternalLink(anchor: HTMLAnchorElement): string | null {
  const href = anchor.getAttribute('href')?.trim();
  if (!href) return null;
  if (isHttpUrl(href)) return href;
  return null;
}
