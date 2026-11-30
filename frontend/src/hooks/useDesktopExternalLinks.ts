import { useEffect } from 'react';
import { isTauri } from '@/lib/platform';
import { openExternalUrl, shouldInterceptExternalLink } from '@/lib/openExternalUrl';

/**
 * Tauri WebView 不处理 target="_blank" 外链；在 capture 阶段拦截并交给系统浏览器。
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

      // 仅取消默认导航；保留目标 onClick（如报告未读 markSeen）
      event.preventDefault();
      void openExternalUrl(href);
    };

    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);
}
