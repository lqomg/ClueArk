const IMAGE_EXT = /\.(jpe?g|png|gif|webp|avif)(\?|#|$)/i;
/** Split tag name so static HTML linters do not treat this file as markup (broken-image). */
const IMG = 'img';
const IMG_SRC_RE = new RegExp(`<${IMG}\\b[^>]*\\bsrc=["']([^"']+)["'][^>]*>`, 'gi');
const IMG_SRCSET_RE = new RegExp(`<${IMG}\\b[^>]*\\bsrcset=["']([^"']+)["'][^>]*>`, 'gi');
const CONTENT_PATH_HINT = /\/(image|img|images|media|photo|photos|uploads?)\//i;

function asUrl(raw: unknown): string {
  if (typeof raw === 'string') return raw.trim();
  if (raw && typeof raw === 'object') {
    const rec = raw as Record<string, unknown>;
    const nested = rec.$ && typeof rec.$ === 'object' ? (rec.$ as Record<string, unknown>) : null;
    const url = rec.url ?? nested?.url ?? rec.href;
    if (typeof url === 'string') return url.trim();
  }
  return '';
}

/** Keep HTML string for body image extraction; object fields use common text slots. */
function asHtmlChunk(raw: unknown): string {
  if (typeof raw === 'string') return raw;
  if (!raw || typeof raw !== 'object') return '';
  const o = raw as Record<string, unknown>;
  if (typeof o._ === 'string') return o._;
  if (typeof o['#text'] === 'string') return o['#text'];
  return '';
}

function isLikelyImageUrl(url: string): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  } catch {
    return false;
  }
  return (
    IMAGE_EXT.test(url) ||
    /\/media\//i.test(url) ||
    url.includes('og-image') ||
    CONTENT_PATH_HINT.test(url)
  );
}

function resolveAgainst(base: string, raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('data:')) return '';
  try {
    return new URL(trimmed, base || undefined).toString();
  } catch {
    return '';
  }
}

function firstSrcsetUrl(srcset: string): string {
  // "a.jpg 1x, b.jpg 2x" / "a.jpg 300w, b.jpg 600w"
  const first = srcset.split(',')[0]?.trim() ?? '';
  return first.split(/\s+/)[0]?.trim() ?? '';
}

function pickImageFromHtml(html: string, baseUrl: string): string {
  if (!html) return '';
  IMG_SRC_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = IMG_SRC_RE.exec(html))) {
    const abs = resolveAgainst(baseUrl, m[1] ?? '');
    if (abs && isLikelyImageUrl(abs)) return abs.slice(0, 2048);
  }
  IMG_SRCSET_RE.lastIndex = 0;
  while ((m = IMG_SRCSET_RE.exec(html))) {
    const abs = resolveAgainst(baseUrl, firstSrcsetUrl(m[1] ?? ''));
    if (abs && isLikelyImageUrl(abs)) return abs.slice(0, 2048);
  }
  return '';
}

function itemBaseUrl(item: Record<string, unknown>): string {
  return asUrl(item.link) || asUrl(item.id) || asUrl(item.guid);
}

function itemHtmlBlob(item: Record<string, unknown>): string {
  return [
    asHtmlChunk(item['content:encoded']),
    asHtmlChunk(item.contentEncoded),
    asHtmlChunk(item.content),
    asHtmlChunk(item.description),
    asHtmlChunk(item.summary),
  ]
    .filter(Boolean)
    .join('\n');
}

/** Pick first image from rss-parser item: enclosure / media / body HTML. */
export function pickRssImageUrl(item: Record<string, unknown>): string {
  const enclosure = asUrl(item.enclosure);
  if (
    enclosure &&
    (isLikelyImageUrl(enclosure) ||
      String((item.enclosure as { type?: string })?.type ?? '').startsWith('image/'))
  ) {
    return enclosure.slice(0, 2048);
  }
  const mediaContent = item.mediaContent ?? item['media:content'];
  const mediaList = Array.isArray(mediaContent) ? mediaContent : mediaContent ? [mediaContent] : [];
  for (const m of mediaList) {
    const url = asUrl(m);
    const type = String(
      (m as { type?: string; $?: { type?: string } })?.type ??
        (m as { $?: { type?: string } })?.$?.type ??
        '',
    );
    if (url && (type.startsWith('image/') || isLikelyImageUrl(url))) return url.slice(0, 2048);
  }
  const thumb = asUrl(item.mediaThumbnail ?? item['media:thumbnail']);
  if (thumb) return thumb.slice(0, 2048);

  const fromHtml = pickImageFromHtml(itemHtmlBlob(item), itemBaseUrl(item));
  if (fromHtml) return fromHtml;
  return '';
}

export function pickFirstHttpImage(urls: unknown): string {
  const list = Array.isArray(urls) ? urls : [];
  for (const raw of list.slice(0, 4)) {
    const url = String(raw ?? '').trim();
    try {
      const u = new URL(url);
      if (u.protocol === 'http:' || u.protocol === 'https:') return url.slice(0, 2048);
    } catch {
      continue;
    }
  }
  return '';
}
