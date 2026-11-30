/**
 * Some RSS pubDate/isoDate label local wall time as GMT/UTC; standard parsing yields wrong instant.
 * Configurable offset correction per feed root hostname.
 *
 * New source: append an entry here (hostSuffix + offsetMs + reason).
 */
export type RssPublishedAtFeedRule = {
  /** Compared to `new URL(feedUrl).hostname` lowercased: exact match or subdomain (*.suffix). */
  hostSuffix: string;
  /** Milliseconds added to rss-parser Date. InfoQ mislabeled GMT uses -8h. */
  offsetMs: number;
  /** Maintainer-readable note; not used in logic. */
  reason: string;
};

export const RSS_PUBLISHED_AT_FEED_RULES: readonly RssPublishedAtFeedRule[] = [
  {
    hostSuffix: 'infoq.cn',
    offsetMs: -8 * 60 * 60 * 1000,
    reason: 'pubDate 使用中国本地钟点却标 GMT；按 UTC 解析会晚 8 小时',
  },
];

function hostnameFromFeedUrl(feedUrl: string): string | null {
  const t = feedUrl?.trim();
  if (!t) return null;
  try {
    return new URL(t).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function hostMatchesRule(hostname: string, hostSuffix: string): boolean {
  const h = hostname;
  const s = hostSuffix.toLowerCase();
  return h === s || h.endsWith(`.${s}`);
}

/** Apply first matching rule for feed URL hostname; unchanged if no match. */
export function applyRssPublishedAtFeedCorrection(feedUrl: string, publishedAt: Date | null): Date | null {
  if (publishedAt == null || Number.isNaN(publishedAt.getTime())) return publishedAt;
  const host = hostnameFromFeedUrl(feedUrl);
  if (!host) return publishedAt;
  for (let i = 0; i < RSS_PUBLISHED_AT_FEED_RULES.length; i++) {
    const rule = RSS_PUBLISHED_AT_FEED_RULES[i];
    if (hostMatchesRule(host, rule.hostSuffix)) {
      return new Date(publishedAt.getTime() + rule.offsetMs);
    }
  }
  return publishedAt;
}
