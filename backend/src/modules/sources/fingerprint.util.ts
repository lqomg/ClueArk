import { createHash } from 'crypto';
import { SOURCE_KIND, type SourceKind } from './source-kind';
import type { SocialPlatform } from './social-platform';
import { SOCIAL_PLATFORM } from './social-platform';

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

export function buildFingerprint(
  kind: SourceKind,
  input: {
    rssFeedUrl?: string;
    webUrl?: string;
    socialPlatform?: SocialPlatform;
    socialUserId?: string;
  },
): string | null {
  if (kind === SOURCE_KIND.RSS) {
    const key = input.rssFeedUrl ? fingerprintUrlKey(input.rssFeedUrl) : null;
    return key ? `rss|${key}` : null;
  }

  if (kind === SOURCE_KIND.WEB) {
    const key = input.webUrl ? fingerprintUrlKey(input.webUrl) : null;
    return key ? `web|${key}` : null;
  }

  if (kind === SOURCE_KIND.SOCIAL) {
    const platform = input.socialPlatform?.trim();
    const userId = input.socialUserId?.trim();
    if (!platform || !userId) return null;
    return `social|${platform}|${userId}`;
  }

  return null;
}

export function contentHash(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export function openUrlForSource(
  kind: SourceKind,
  rss?: { feedUrl?: string; siteUrl?: string },
  social?: { platform?: string; screenName?: string; profileUrl?: string },
  web?: { url?: string },
): string {
  if (kind === SOURCE_KIND.RSS) {
    if (rss?.feedUrl) return rss.feedUrl;
    if (rss?.siteUrl) return rss.siteUrl;
  }

  if (kind === SOURCE_KIND.SOCIAL) {
    if (social?.profileUrl?.trim()) return social.profileUrl.trim();
    const sn = social?.screenName?.replace(/^@/, '').trim();
    if (!sn) return '';
    const platform = social?.platform?.trim().toLowerCase();
    if (platform === SOCIAL_PLATFORM.TRUTHSOCIAL) {
      return `https://truthsocial.com/@${encodeURIComponent(sn)}`;
    }
    return `https://x.com/${encodeURIComponent(sn)}`;
  }

  if (kind === SOURCE_KIND.WEB) {
    return web?.url?.trim() ?? '';
  }

  return '';
}
