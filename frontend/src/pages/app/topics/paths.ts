/** 专题路径：专题阅读页为主页；进展 / 证据为下钻子页。 */

function withShareLang(path: string, lang?: string | null): string {
  const locale = String(lang ?? '').trim();
  if (!locale) return path;
  const join = path.includes('?') ? '&' : '?';
  return `${path}${join}lang=${encodeURIComponent(locale)}`;
}

/** 公开分享落地（Open Graph HTML；网关反代到 backend） */
export function monitorSharePath(monitorId: string, lang?: string | null): string {
  return withShareLang(`/s/t/${encodeURIComponent(monitorId)}`, lang);
}

/** 专题分享绝对 URL（发给微信 / WhatsApp 等） */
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

/** 进展公开分享落地 */
export function developmentSharePath(
  developmentId: string,
  lang?: string | null,
): string {
  return withShareLang(`/s/d/${encodeURIComponent(developmentId)}`, lang);
}

/** 进展分享绝对 URL */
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

/** 专题阅读页（情报主页） */
export function monitorOverviewPath(monitorId: string): string {
  return `/app/topics/${encodeURIComponent(monitorId)}`;
}

/** 进展全页 */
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

/** 原文/证据全页 */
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
