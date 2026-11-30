import type { SupportedLocale } from './locale.utils';

export type TranslationTextPair = {
  title: string;
  summary: string;
};

export type TranslationCompletenessReason =
  | 'empty_title'
  | 'empty_summary'
  | 'title_soft_tail'
  | 'summary_soft_tail'
  | 'summary_too_short'
  | 'title_too_short'
  | 'unbalanced_quotes';

export type TranslationCompletenessResult =
  | { ok: true }
  | { ok: false; reasons: TranslationCompletenessReason[] };

/** Strict CJK function-word tail (excludes certain final particles; reduces false positives) */
const STRICT_SOFT_TAIL_CJK = /[及与和的了着过为于把被给对从]$/u;
const STRICT_SOFT_TAIL_KO = /[의과와은는이가을를]$/u;
const STRICT_SOFT_TAIL_EN = /\b(and|or|the|a|an|of|to|for|with|named)$/i;
const SENTENCE_END = /[。！？.!?…」』”]$/u;

function hasUnbalancedCjkQuotes(text: string): boolean {
  const t = String(text ?? '');
  const pairs: Array<[string, string]> = [
    ['「', '」'],
    ['『', '』'],
    ['“', '”'],
  ];
  for (const [open, close] of pairs) {
    const left = (t.match(new RegExp(open, 'g')) || []).length;
    const right = (t.match(new RegExp(close, 'g')) || []).length;
    if (left !== right) return true;
  }
  return false;
}

function looksStrictSoftTail(text: string, locale: SupportedLocale): boolean {
  const t = String(text ?? '').trim();
  if (!t || SENTENCE_END.test(t)) return false;
  switch (locale) {
    case 'zh-CN':
    case 'ja':
      // Trailing conjunction+new fragments; update-like tokens excluded from the function-word table
      return STRICT_SOFT_TAIL_CJK.test(t) || /[及与和]新$/u.test(t);
    case 'ko':
      return t.length >= 12 && STRICT_SOFT_TAIL_KO.test(t);
    case 'en':
    default:
      return STRICT_SOFT_TAIL_EN.test(t);
  }
}

/**
 * High-confidence obviously incomplete translation check (hot path).
 * Blocks mid-sentence fragments only—not translation quality.
 *
 * Rules: strict function-word tail ∪ very short summary ∪ tiny title ∪ mismatched CJK quotes
 */
export function assessTranslationCompleteness(
  source: TranslationTextPair,
  translated: TranslationTextPair,
  locale: SupportedLocale,
): TranslationCompletenessResult {
  const srcTitle = String(source.title ?? '').trim();
  const srcSummary = String(source.summary ?? '').trim();
  const dstTitle = String(translated.title ?? '').trim();
  const dstSummary = String(translated.summary ?? '').trim();
  const reasons: TranslationCompletenessReason[] = [];

  if (srcTitle && !dstTitle) reasons.push('empty_title');
  if (srcSummary && !dstSummary) reasons.push('empty_summary');

  if (looksStrictSoftTail(dstTitle, locale)) reasons.push('title_soft_tail');
  if (looksStrictSoftTail(dstSummary, locale)) reasons.push('summary_soft_tail');

  if (
    srcSummary.length >= 80 &&
    dstSummary.length > 0 &&
    dstSummary.length / srcSummary.length < 0.15 &&
    !SENTENCE_END.test(dstSummary)
  ) {
    reasons.push('summary_too_short');
  }

  // Ultra-short title: long source, tiny translation (e.g. 2 chars); ≤2 avoids short claim titles
  const titleAbsCap = locale === 'en' ? 8 : 2;
  if (srcTitle.length >= 20 && dstTitle.length > 0 && dstTitle.length <= titleAbsCap) {
    reasons.push('title_too_short');
  }

  if (hasUnbalancedCjkQuotes(dstTitle) || hasUnbalancedCjkQuotes(dstSummary)) {
    reasons.push('unbalanced_quotes');
  }

  if (reasons.length) return { ok: false, reasons };
  return { ok: true };
}

export function isTranslationComplete(
  source: TranslationTextPair,
  translated: TranslationTextPair,
  locale: SupportedLocale,
): boolean {
  return assessTranslationCompleteness(source, translated, locale).ok;
}
