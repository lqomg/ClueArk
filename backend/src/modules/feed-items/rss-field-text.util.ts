/**
 * rss-parser / xml2js often parses HTML-bearing fields as objects (e.g. Fierce Biotech title with <a>).
 * Normalize to plain text or URL string before ingest.
 */

function trimOrEmpty(s: string): string {
  return s.trim();
}

/** Extract readable text from rss-parser fields (title / summary / content, etc.). */
export function rssFieldText(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'string') return trimOrEmpty(value);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);

  if (Array.isArray(value)) {
    return trimOrEmpty(value.map((v) => rssFieldText(v)).filter(Boolean).join(' '));
  }

  if (typeof value !== 'object') return '';

  const o = value as Record<string, unknown>;
  if (typeof o._ === 'string') return trimOrEmpty(o._);
  if (typeof o['#text'] === 'string') return trimOrEmpty(o['#text']);
  if (typeof o.value === 'string') return trimOrEmpty(o.value);

  const parts: string[] = [];
  for (const key of Object.keys(o)) {
    if (key === '$') continue;
    const part = rssFieldText(o[key]);
    if (part) parts.push(part);
  }
  return trimOrEmpty(parts.join(' '));
}

/**
 * Pick RSS summary source text for ingest.
 * Do not prefer contentSnippet: Product Hunt Atom etc. drop tagline, leaving only “Discussion | Link”.
 * Longest de-tagged non-nav candidate among content / summary / description / contentSnippet.
 */
export function pickRssSummaryFieldText(item: {
  content?: unknown;
  summary?: unknown;
  description?: unknown;
  contentSnippet?: unknown;
  'content:encoded'?: unknown;
}): string {
  const rawCandidates = [
    rssFieldText(item.content),
    rssFieldText(item['content:encoded']),
    rssFieldText(item.summary),
    rssFieldText(item.description),
    rssFieldText(item.contentSnippet),
  ].filter(Boolean);

  let best = '';
  let bestScore = -1;
  for (const raw of rawCandidates) {
    const text = raw
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;
    // PH Atom etc.: link nav mistaken for snippet
    const navOnly = /^(discussion\s*\|\s*link|link\s*\|\s*discussion)$/i.test(text);
    const score = navOnly ? 0 : text.length;
    if (score > bestScore) {
      best = text;
      bestScore = score;
    }
  }
  return best;
}

function hrefFromAttrs(attrs: unknown): string | null {
  if (!attrs || typeof attrs !== 'object') return null;
  const href = (attrs as Record<string, unknown>).href;
  if (typeof href === 'string' && href.trim()) return href.trim();
  return null;
}

/** Extract URL or relative path from link / guid fields. */
export function rssFieldLink(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value === 'string') {
    const t = value.trim();
    return t || null;
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    const t = String(value).trim();
    return t || null;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      const link = rssFieldLink(item);
      if (link) return link;
    }
    return null;
  }

  if (typeof value !== 'object') return null;

  const o = value as Record<string, unknown>;
  const directHref = hrefFromAttrs(o.$) ?? (typeof o.href === 'string' ? o.href.trim() : null);
  if (directHref) return directHref;

  if (Array.isArray(o.a)) {
    for (const a of o.a) {
      const link = rssFieldLink(a);
      if (link) return link;
    }
  }

  const text = rssFieldText(value);
  if (/^https?:\/\//i.test(text)) return text;

  return null;
}
