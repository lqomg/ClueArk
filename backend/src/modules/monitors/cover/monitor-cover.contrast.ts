/** sRGB relative luminance in [0, 1] for #RGB / #RRGGBB. */
export function hexLuminance(hex: string): number {
  const raw = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(raw)) return 0.5;
  const full =
    raw.length === 3
      ? raw
          .split('')
          .map((c) => `${c}${c}`)
          .join('')
      : raw;
  const channel = (i: number) => {
    const v = parseInt(full.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}

/** WCAG contrast ratio between two hex colors (≥1). */
export function contrastRatio(a: string, b: string): number {
  const la = hexLuminance(a);
  const lb = hexLuminance(b);
  const light = Math.max(la, lb);
  const dark = Math.min(la, lb);
  return (light + 0.05) / (dark + 0.05);
}

/**
 * Pick the first candidate with contrast ≥ minRatio against `surface`,
 * else the highest-contrast candidate.
 */
export function pickOnColor(
  surface: string,
  candidates: readonly string[],
  minRatio = 4.5,
): string {
  let best = candidates[0] ?? '#111111';
  let bestRatio = 0;
  for (const c of candidates) {
    const r = contrastRatio(surface, c);
    if (r >= minRatio) return c;
    if (r > bestRatio) {
      bestRatio = r;
      best = c;
    }
  }
  return best;
}

/** Light text vs dark text for a filled surface. */
export function inkOn(
  surface: string,
  light = '#f7f4ee',
  dark = '#141210',
): string {
  return pickOnColor(surface, [light, dark], 4.5);
}
