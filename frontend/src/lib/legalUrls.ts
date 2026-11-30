/** Marketing site official legal docs (full text). Keep in sync with `app/lib/legalUrls.ts`. */
const OFFICIAL_LEGAL_ORIGIN = 'https://clueark.com';

function usesChineseLegalDocs(locale: string | undefined | null): boolean {
  const lang = (locale ?? '').toLowerCase();
  return lang === 'zh-cn' || lang.startsWith('zh');
}

/** Same-origin relative paths (prefer for web in-app links; avoid SPA summary hop) */
export function getLegalPrivacyPath(locale?: string | null): string {
  return usesChineseLegalDocs(locale) ? '/legal/privacy.html' : '/legal/privacy.en.html';
}

export function getLegalTermsPath(locale?: string | null): string {
  return usesChineseLegalDocs(locale) ? '/legal/terms.html' : '/legal/terms.en.html';
}

/** zh* → Chinese official doc; else English official doc (absolute URL for app / external links) */
export function getOfficialLegalPrivacyUrl(locale?: string | null): string {
  return `${OFFICIAL_LEGAL_ORIGIN}${getLegalPrivacyPath(locale)}`;
}

export function getOfficialLegalTermsUrl(locale?: string | null): string {
  return `${OFFICIAL_LEGAL_ORIGIN}${getLegalTermsPath(locale)}`;
}
