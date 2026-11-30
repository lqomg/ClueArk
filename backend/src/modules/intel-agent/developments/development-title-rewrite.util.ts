/** 存量进展标题是否像被截断 / 污染，需要重写成短主张。 */
export function needsDevelopmentTitleRewrite(title: string): boolean {
  const t = String(title ?? '').trim();
  if (!t) return false;
  if (t.length >= 280) return true;
  if (/…\s*$/.test(t) || /\.\.\.\s*$/.test(t)) return true;
  if (/structuredFact|whyItMatters|mergeMode|attachDecision/i.test(t)) return true;
  // 较长且停在半截英文词 / 数字，不像完整句
  if (t.length >= 200 && /[A-Za-z0-9]$/.test(t) && !/[.!?。！？]$/.test(t)) return true;
  return false;
}

/** summary 是否像被截断，重写标题时一并补全。 */
export function needsDevelopmentSummaryRewrite(summary: string): boolean {
  const s = String(summary ?? '').trim();
  if (!s) return false;
  if (/…\s*$/.test(s) || /\.\.\.\s*$/.test(s)) return true;
  if (s.length >= 480 && /[A-Za-z0-9]$/.test(s) && !/[.!?。！？'"]$/.test(s)) return true;
  return false;
}
