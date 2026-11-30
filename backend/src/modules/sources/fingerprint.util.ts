import { createHash } from 'crypto';

/** URL fingerprint: strip hash, common tracking params; lowercase host. */
export function fingerprintUrlKey(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    u.hash = '';
    const params = u.searchParams;
    const drop = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid'];
    for (const k of drop) params.delete(k);
    const qs = params.toString();
    u.search = qs ? `?${qs}` : '';
    const host = u.hostname.toLowerCase();
    const path = u.pathname.replace(/\/+$/, '') || '/';
    return `${u.protocol}//${host}${path}${u.search}`;
  } catch {
    return null;
  }
}

export function contentHash(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}
