/** Whether an existing development title looks truncated/polluted and needs a short-claim rewrite. */
export function needsDevelopmentTitleRewrite(title: string): boolean {
  const t = String(title ?? '').trim();
  if (!t) return false;
  if (t.length >= 280) return true;
  if (/…\s*$/.test(t) || /\.\.\.\s*$/.test(t)) return true;
  if (/structuredFact|whyItMatters|mergeMode|attachDecision/i.test(t)) return true;
  // Long and ends mid English word/digit, not a complete sentence
  if (t.length >= 200 && /[A-Za-z0-9]$/.test(t) && !/[.!?。！？]$/.test(t)) return true;
  return false;
}

/** Whether summary looks truncated; rewrite title path may complete it too. */
export function needsDevelopmentSummaryRewrite(summary: string): boolean {
  const s = String(summary ?? '').trim();
  if (!s) return false;
  if (/…\s*$/.test(s) || /\.\.\.\s*$/.test(s)) return true;
  if (s.length >= 480 && /[A-Za-z0-9]$/.test(s) && !/[.!?。！？'"]$/.test(s)) return true;
  return false;
}