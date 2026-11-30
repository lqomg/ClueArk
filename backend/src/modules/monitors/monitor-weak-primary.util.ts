/**
 * Weak-primary heuristic: help center / FAQ / support pages add little signal; not valid as primary.
 */

const WEAK_PRIMARY_PATTERN =
  /\/help(?:\/|$|\?)|\/support(?:\/|$|\?)|\/faq(?:\/|$|\?)|\/faqs(?:\/|$|\?)|\/knowledge(?:base)?(?:\/|$|\?)|help[_-]?center|帮助中心|客服中心|常见问题|使用帮助|帮助与支持/i;

export function isWeakPrimaryCandidate(input: {
  displayName?: string;
  url?: string;
  note?: string;
}): boolean {
  const text = [input.displayName, input.url, input.note]
    .map((x) => String(x ?? '').trim())
    .filter(Boolean)
    .join(' ');
  if (!text) return false;
  return WEAK_PRIMARY_PATTERN.test(text);
}
