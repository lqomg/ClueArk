/** Topic routes: read page is home; development/evidence are drill-down. */

function withShareLang(path: string, lang?: string | null): string {
  const locale = String(lang ?? '').trim();
  if (!locale) return path;
  const join = path.includes('?') ? '&' : '?';
  return `${path}${join}lang=${encodeURIComponent(locale)}`;
}

/** Public share landing (Open Graph HTML; gateway proxies backend) */
export function monitorSharePath(monitorId: string, lang?: string | null): string {
  return withShareLang(`/s/t/${encodeURIComponent(monitorId)}`, lang);
}

/** Absolute topic share URL (WeChat / WhatsApp, etc.) */
export function monitorShareUrl(
  monitorId: string,
  opts?: { origin?: string; lang?: string | null },
): string {
  const origin =
    opts?.origin ??
    (typeof window !== 'undefined' ? window.location.origin : '');
  const base = String(origin || '').replace(/\/+$/, '') || 'https://clueark.com';
  return `${base}${monitorSharePath(monitorId, opts?.lang)}`;
}

/** Public development share landing */
export function developmentSharePath(
  developmentId: string,
  lang?: string | null,
): string {
  return withShareLang(`/s/d/${encodeURIComponent(developmentId)}`, lang);
}

/** Absolute development share URL */
export function developmentShareUrl(
  developmentId: string,
  opts?: { origin?: string; lang?: string | null },
): string {
  const origin =
    opts?.origin ??
    (typeof window !== 'undefined' ? window.location.origin : '');
  const base = String(origin || '').replace(/\/+$/, '') || 'https://clueark.com';
  return `${base}${developmentSharePath(developmentId, opts?.lang)}`;
}

/** Topic read page (intel home) */
export function monitorOverviewPath(monitorId: string): string {
  return `/app/topics/${encodeURIComponent(monitorId)}`;
}

/** Full development page */
export function monitorDevelopmentPath(
  monitorId: string,
  developmentId: string,
  opts?: { focusItemId?: string },
): string {
  const base = `/app/topics/${encodeURIComponent(monitorId)}/developments/${encodeURIComponent(developmentId)}`;
  const focus = opts?.focusItemId?.trim();
  if (!focus) return base;
  return `${base}?item=${encodeURIComponent(focus)}`;
}

/** Full source/evidence page */
export function monitorFeedItemPath(
  monitorId: string,
  itemId: string,
  opts?: { developmentId?: string },
): string {
  const base = `/app/topics/${encodeURIComponent(monitorId)}/items/${encodeURIComponent(itemId)}`;
  const developmentId = opts?.developmentId?.trim();
  if (!developmentId) return base;
  return `${base}?developmentId=${encodeURIComponent(developmentId)}`;
}

export function feedItemStandalonePath(itemId: string, opts?: { developmentId?: string }): string {
  const base = `/app/items/${encodeURIComponent(itemId)}`;
  const developmentId = opts?.developmentId?.trim();
  if (!developmentId) return base;
  return `${base}?developmentId=${encodeURIComponent(developmentId)}`;
}
