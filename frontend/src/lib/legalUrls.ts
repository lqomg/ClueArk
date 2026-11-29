/** 官网正式协议（完整文本）。与 `app/lib/legalUrls.ts` 保持同步。 */
const OFFICIAL_LEGAL_ORIGIN = 'https://clueark.com';

function usesChineseLegalDocs(locale: string | undefined | null): boolean {
  const lang = (locale ?? '').toLowerCase();
  return lang === 'zh-cn' || lang.startsWith('zh');
}

/** 同源相对路径（Web 内链优先用这个，避免再绕一层 SPA 摘要页） */
export function getLegalPrivacyPath(locale?: string | null): string {
  return usesChineseLegalDocs(locale) ? '/legal/privacy.html' : '/legal/privacy.en.html';
}

export function getLegalTermsPath(locale?: string | null): string {
  return usesChineseLegalDocs(locale) ? '/legal/terms.html' : '/legal/terms.en.html';
}

/** zh* → 中文正式稿；其余语言 → 英文正式稿（绝对 URL，给 App / 外链） */
export function getOfficialLegalPrivacyUrl(locale?: string | null): string {
  return `${OFFICIAL_LEGAL_ORIGIN}${getLegalPrivacyPath(locale)}`;
}

export function getOfficialLegalTermsUrl(locale?: string | null): string {
  return `${OFFICIAL_LEGAL_ORIGIN}${getLegalTermsPath(locale)}`;
}
