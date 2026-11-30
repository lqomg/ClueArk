/** Discover RSS/Atom alternate links in HTML (Heng suggest probe). */

const ALTERNATE_RE =
  /<link[^>]+rel=["'][^"']*alternate[^"']*["'][^>]*>/gi;
const TYPE_FEED_RE = /type=["'](application\/(rss|atom)\+xml|text\/xml)["']/i;
const HREF_RE = /href=["']([^"']+)["']/i;

export function discoverRssFeedUrlsFromHtml(html: string, pageUrl: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  let base: URL;
  try {
    base = new URL(pageUrl);
  } catch {
    return [];
  }

  const push = (raw: string) => {
    const t = raw.trim();
    if (!t) return;
    try {
      const abs = new URL(t, base).toString();
      if (seen.has(abs)) return;
      seen.add(abs);
      out.push(abs);
    } catch {
      /* ignore */
    }
  };

  for (const tag of html.match(ALTERNATE_RE) ?? []) {
    if (!TYPE_FEED_RE.test(tag)) continue;
    const href = tag.match(HREF_RE)?.[1];
    if (href) push(href);
  }

  // Only in-page alternates; do not guess /feed /rss /atom.xml (creates many failed-accept tombstones)
  return out.slice(0, 5);
}

/** URLs that redirect to error/404 pages are invalid suggest acceptance targets. */
export function isJunkSuggestTargetUrl(url: string): boolean {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    const path = `${u.pathname}${u.search}`.toLowerCase();
    if (host.startsWith('error.') || host.includes('.error.')) return true;
    return /(?:^|\/)(?:error|404|page-not-found|notfound)(?:\/|$|\.)|tbpc\/error|search\/error/i.test(
      path,
    );
  } catch {
    return true;
  }
}

/** Host root only: not suitable as direct RSS feed trial fetch. */
export function isBareHostUrl(url: string): boolean {
  try {
    const u = new URL(url);
    const path = (u.pathname || '/').replace(/\/+$/, '') || '/';
    return path === '/';
  } catch {
    return true;
  }
}

export function looksLikeSitemapUrl(url: string): boolean {
  try {
    const u = new URL(url);
    const path = u.pathname.toLowerCase();
    return path.endsWith('.xml') && (path.includes('sitemap') || path.endsWith('/sitemap.xml'));
  } catch {
    return false;
  }
}

/** Parse X / Twitter profile URL or @handle */
export function parseXScreenNameFromUrlOrHandle(raw: string): string | null {
  const t = raw.trim();
  if (!t) return null;
  if (/^@?[A-Za-z0-9_]{1,15}$/.test(t)) {
    return t.replace(/^@/, '');
  }
  try {
    const u = new URL(t);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    if (host !== 'x.com' && host !== 'twitter.com' && host !== 'mobile.twitter.com') {
      return null;
    }
    const seg = u.pathname.split('/').filter(Boolean)[0] ?? '';
    if (!seg || ['home', 'explore', 'search', 'i', 'intent', 'share'].includes(seg.toLowerCase())) {
      return null;
    }
    if (!/^[A-Za-z0-9_]{1,15}$/.test(seg)) return null;
    return seg;
  } catch {
    return null;
  }
}
