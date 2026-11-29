const STRING_LIMITS: Record<string, number> = {
  feedUrl: 120,
  topic: 80,
  url: 120,
};

/** Keys allowed in list payloadPreview, per job type (spec whitelist). */
const PREVIEW_KEYS: Record<string, readonly string[]> = {
  send_push: ['userId', 'notificationId'],
  send_email: ['userId', 'notificationId'],
  source_poll: ['kind', 'feedUrl'],
  crawl_social: ['platform', 'screenName', 'userId'],
  process_new_item: ['notificationMode'],
  item_ready: ['clusterId', 'notificationMode'],
  reindex_monitor: ['backfill'],
  reindex_feed_embeddings: ['publishedAfter', 'publishedBefore', 'batchLimit', 'afterId'],
  localize_developments: ['locale', 'locales', 'recentLimit'],
  extract_evidence_image: ['feedItemId'],
  monitor_coverage_repair: ['monitorId'],
};

function isPreviewScalar(v: unknown): boolean {
  return (
    v === null ||
    typeof v === 'string' ||
    typeof v === 'number' ||
    typeof v === 'boolean'
  );
}

function clipString(key: string, value: string): string {
  const max = STRING_LIMITS[key];
  if (max == null || value.length <= max) return value;
  return value.slice(0, max);
}

function putScalar(
  out: Record<string, unknown>,
  key: string,
  raw: unknown,
): void {
  if (!isPreviewScalar(raw)) return;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return;
    out[key] = clipString(key, trimmed);
  } else {
    out[key] = raw;
  }
}

/**
 * Build a list-safe payload subset. Unknown type → null.
 * Known type with no matching keys → {} (still not full payload).
 */
export function buildPayloadPreview(
  type: string,
  payload: unknown,
): Record<string, unknown> | null {
  const keys = PREVIEW_KEYS[type];
  if (!keys) return null;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return null;
  }
  const src = payload as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    if (!(key in src)) continue;
    const raw = src[key];
    if (key === 'locales' && Array.isArray(raw)) {
      const joined = raw
        .map((x) => String(x).trim())
        .filter(Boolean)
        .join('+');
      if (joined) out.locales = joined;
      continue;
    }
    putScalar(out, key, raw);
  }

  // RSS uses feedUrl; web poll nests site URL under web.url — expose as `url` for list.
  if (type === 'source_poll') {
    const feedUrl = typeof out.feedUrl === 'string' ? out.feedUrl : '';
    if (feedUrl) {
      out.url = feedUrl;
    } else {
      const web = src.web;
      if (web && typeof web === 'object' && !Array.isArray(web)) {
        const webUrl = (web as Record<string, unknown>).url;
        putScalar(out, 'url', webUrl);
      }
    }
  }

  return out;
}
