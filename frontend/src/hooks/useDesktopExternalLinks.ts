import { useEffect } from 'react';
import { isTauri } from '@/lib/platform';
import { openExternalUrl, shouldInterceptExternalLink } from '@/lib/openExternalUrl';

/**
 * Tauri WebView ignores target="_blank" externals; capture phase intercept and open in system browser.
 */
export function useDesktopExternalLinks(): void {
  useEffect(() => {
    if (!isTauri()) return;

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      const target = event.target;
      if (!(target instanceof Element)) return;

      const anchor = target.closest('a[href]');
      if (!(anchor instanceof HTMLAnchorElement)) return;

      const href = shouldInterceptExternalLink(anchor);
      if (!href) return;

      // preventDefault only; keep target onClick (e.g. report unread markSeen)
      event.preventDefault();
      void openExternalUrl(href);
    };

    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);
}
