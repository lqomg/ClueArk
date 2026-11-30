import { createHash } from 'crypto';
import { MONITOR_COVER_PALETTES } from './monitor-cover.palettes';
import type {
  MonitorCoverLayoutId,
  MonitorCoverPlan,
} from './monitor-cover.types';

export const MONITOR_COVER_LAYOUT_IDS: readonly MonitorCoverLayoutId[] = [
  'ink_editorial',
  'split_field',
  'horizon_band',
  'paper_rule',
  'diagonal_cut',
  'bold_block',
  'night_ribbon',
  'brand_ember',
] as const;

/** Per-line visual width budget (CJK ≈ 1); Latin narrower so same budget fits longer English */
export const COVER_LINE_UNITS = 14;
export const COVER_MAX_LINES = 2;

export type CoverTitleLayout = {
  lines: string[];
  /** 1 = default size; long titles auto-scale to ~0.86 */
  fontScale: number;
};

/** Stable seed: same monitorId+title → same layout/palette */
export function hashCoverSeed(monitorId: string, title: string): number {
  const digest = createHash('sha256')
    .update(`${monitorId}\0${title.trim()}`)
    .digest();
  return digest.readUInt32BE(0);
}

export function planMonitorCover(monitorId: string, title: string): MonitorCoverPlan {
  const seed = hashCoverSeed(monitorId, title);
  const layoutId = MONITOR_COVER_LAYOUT_IDS[seed % MONITOR_COVER_LAYOUT_IDS.length]!;
  const palette =
    MONITOR_COVER_PALETTES[Math.floor(seed / MONITOR_COVER_LAYOUT_IDS.length) % MONITOR_COVER_PALETTES.length]!;
  return { layoutId, palette, seed };
}

const RE_HAN = /[\u3400-\u9fff]/
const RE_KANA = /[\u3040-\u30ff\u31f0-\u31ff]/
const RE_HANGUL = /[\uac00-\ud7af\u1100-\u11ff\u3130-\u318f]/
const RE_FULLWIDTH = /[\uff01-\uff60\uffe0-\uffe6]/
const RE_LATIN = /[A-Za-z\u00c0-\u024f]/

/** Single-character visual width (relative to CJK = 1) */
export function coverCharUnit(ch: string): number {
  if (!ch) return 0;
  if (/\s/.test(ch)) return 0.35;
  if (RE_HAN.test(ch) || RE_HANGUL.test(ch) || RE_FULLWIDTH.test(ch)) return 1;
  if (RE_KANA.test(ch)) return 0.9;
  if (/[iIlj1.,:;!'|`]/.test(ch)) return 0.32;
  if (/[mwMW@%]/.test(ch)) return 0.78;
  if (RE_LATIN.test(ch) || /[\u0000-\u007f]/.test(ch)) return 0.55;
  return 0.85;
}

export function measureCoverUnits(text: string): number {
  let sum = 0;
  for (const ch of Array.from(text)) sum += coverCharUnit(ch);
  return sum;
}

function truncateToUnits(text: string, maxUnits: number, ellipsis = false): string {
  if (measureCoverUnits(text) <= maxUnits) return text;
  const chars = Array.from(text);
  if (!ellipsis) {
    let acc = 0;
    const out: string[] = [];
    for (const ch of chars) {
      const w = coverCharUnit(ch);
      if (acc + w > maxUnits) break;
      out.push(ch);
      acc += w;
    }
    return out.join('').trimEnd();
  }
  const dots = '…';
  const dotsW = coverCharUnit(dots);
  let acc = 0;
  const out: string[] = [];
  for (const ch of chars) {
    const w = coverCharUnit(ch);
    if (acc + w + dotsW > maxUnits) break;
    out.push(ch);
    acc += w;
  }
  const base = out.join('').trimEnd();
  return base ? `${base}${dots}` : dots;
}

/**
 * Wrap by visual width (CJK/JP/KR/EN/mixed share one budget).
 * Latin-heavy: prefer breaks at spaces; CJK/Hangul hard-break per character.
 */
export function wrapCoverTitle(
  title: string,
  maxUnitsPerLine = COVER_LINE_UNITS,
  maxLines = COVER_MAX_LINES,
): string[] {
  const text = title.replace(/\s+/g, ' ').trim();
  if (!text) return [''];

  const chars = Array.from(text);
  const latinCount = chars.filter((c) => RE_LATIN.test(c)).length;
  const preferWords = latinCount >= Math.ceil(chars.length * 0.45);

  if (preferWords) {
    return wrapLatinWords(text, maxUnitsPerLine, maxLines);
  }
  return wrapVisualChars(chars, maxUnitsPerLine, maxLines);
}

function wrapLatinWords(text: string, maxUnits: number, maxLines: number): string[] {
  const words = text.split(' ').filter(Boolean);
  const lines: string[] = [];
  let current = '';

  const flush = (line: string, more: boolean) => {
    if (!line) return;
    if (lines.length >= maxLines - 1 && more) {
      lines.push(truncateToUnits(line, maxUnits, true));
      return;
    }
    lines.push(line);
  };

  for (let i = 0; i < words.length; i++) {
    const word = words[i]!;
    const next = current ? `${current} ${word}` : word;
    const restAfter = words.slice(i + 1).length > 0;

    if (measureCoverUnits(next) <= maxUnits) {
      current = next;
      continue;
    }

    if (current) {
      const more = true;
      if (lines.length >= maxLines - 1) {
        const tail = [current, word, ...words.slice(i + 1)].join(' ');
        lines.push(truncateToUnits(tail, maxUnits, true));
        return lines;
      }
      flush(current, more);
      current = '';
    }

    if (measureCoverUnits(word) <= maxUnits) {
      current = word;
    } else {
      // Hard-split overlong word
      if (lines.length >= maxLines - 1) {
        lines.push(truncateToUnits([word, ...words.slice(i + 1)].join(' '), maxUnits, true));
        return lines;
      }
      lines.push(truncateToUnits(word, maxUnits, restAfter || words.slice(i + 1).length > 0));
      current = '';
    }
  }

  if (current && lines.length < maxLines) {
    if (lines.length === maxLines - 1 && measureCoverUnits(current) > maxUnits) {
      lines.push(truncateToUnits(current, maxUnits, true));
    } else {
      lines.push(current);
    }
  }
  return lines.length ? lines : [truncateToUnits(text, maxUnits, true)];
}

function wrapVisualChars(chars: string[], maxUnits: number, maxLines: number): string[] {
  const lines: string[] = [];
  let current: string[] = [];
  let acc = 0;

  const pushLine = (parts: string[], ellipsis: boolean) => {
    const raw = parts.join('').trim();
    if (!raw && !ellipsis) return;
    lines.push(ellipsis ? truncateToUnits(raw || parts.join(''), maxUnits, true) : raw);
  };

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]!;
    const w = coverCharUnit(ch);
    const atLastLine = lines.length >= maxLines - 1;
    const hasMore = i < chars.length - 1;

    if (acc + w <= maxUnits) {
      current.push(ch);
      acc += w;
      continue;
    }

    if (atLastLine) {
      pushLine([...current, ...chars.slice(i)], true);
      return lines.length ? lines : [truncateToUnits(chars.join(''), maxUnits, true)];
    }

    // Soft break: trim trailing space; rewind to last space when recent
    const joined = current.join('');
    const sp = joined.lastIndexOf(' ');
    if (sp > 0 && measureCoverUnits(joined.slice(0, sp)) >= maxUnits * 0.45) {
      pushLine(Array.from(joined.slice(0, sp)), false);
      const leftover = joined.slice(sp + 1);
      current = Array.from(leftover);
      acc = measureCoverUnits(leftover);
      if (ch !== ' ') {
        current.push(ch);
        acc += w;
      }
      continue;
    }

    if (current.length) {
      pushLine(current, false);
    }
    current = ch === ' ' ? [] : [ch];
    acc = ch === ' ' ? 0 : w;

    if (!hasMore && current.length) {
      pushLine(current, false);
      current = [];
      acc = 0;
    }
  }

  if (current.length && lines.length < maxLines) {
    pushLine(current, false);
  }
  return lines.length ? lines : [''];
}

export function coverTitleFontScale(lines: string[]): number {
  const widths = lines.map((l) => measureCoverUnits(l));
  const maxW = Math.max(0, ...widths);
  const total = widths.reduce((a, b) => a + b, 0);
  if (maxW > 13.2 || total > 24 || (lines.length >= 2 && maxW > 11.5)) return 0.86;
  return 1;
}

export function layoutCoverTitle(title: string): CoverTitleLayout {
  const lines = wrapCoverTitle(title);
  return { lines, fontScale: coverTitleFontScale(lines) };
}

/** Cover entities: dedupe and truncate; watermark uses first, footer up to 3 */
export function normalizeCoverEntities(entities: unknown, max = 3): string[] {
  if (!Array.isArray(entities)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of entities) {
    const t = String(raw ?? '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!t) continue;
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(truncateToUnits(t, 18, true));
    if (out.length >= max) break;
  }
  return out;
}

export function coverWatermarkText(entities: string[]): string {
  return entities[0] ?? '';
}

export function scaledCoverFontSize(base: number, fontScale: number): number {
  // Thumbnail ~0.1–0.15 canvas scale; floor size so title stays readable on cards
  return Math.max(52, Math.round(base * fontScale));
}

export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildMonitorCoverObjectKey(png: Buffer): string {
  const hash = createHash('sha256').update(png).digest('hex').slice(0, 32);
  return `monitor-covers/${hash}.png`;
}
