export const SOCIAL_POST_TYPES = ['original', 'repost', 'quote', 'reply', 'unknown'] as const;
export type SocialPostType = (typeof SOCIAL_POST_TYPES)[number];

export const SOCIAL_ITEM_QUALITIES = [
  'normal',
  'link_only',
  'media_only',
  'too_short',
  'repost_only',
] as const;
export type SocialItemQuality = (typeof SOCIAL_ITEM_QUALITIES)[number];

export const SOCIAL_CONTENT_ROLES = [
  'authored_text',
  'authored_with_link',
  'shared_link',
  'quote',
  'repost',
  'reply',
  'media_only',
  'unknown',
] as const;
export type SocialContentRole = (typeof SOCIAL_CONTENT_ROLES)[number];

export type SocialLinkPreview = {
  url: string;
  title: string;
  description: string;
  providerName: string;
};

export type FeedItemSocialMetaInput = {
  platform?: string;
  postId?: string;
  postType?: string;
  authorScreenName?: string;
  referencedAuthorScreenName?: string;
  hasMedia?: boolean;
  expandedUrls?: string[];
  authoredText?: string;
  quotedText?: string;
  linkPreviews?: Array<Partial<SocialLinkPreview>>;
};

export type FeedItemSocialMeta = {
  platform: string;
  postId: string;
  postType: SocialPostType;
  authorScreenName: string;
  referencedAuthorScreenName: string;
  hasMedia: boolean;
  expandedUrls: string[];
  quality: SocialItemQuality;
  semanticEligible: boolean;
  sourceFeedEligible: boolean;
  skipReason: string;
  authoredText: string;
  quotedText: string;
  linkPreviews: SocialLinkPreview[];
  contentRole: SocialContentRole;
};

export const AUTHOR_DEVELOPMENT_SKIP_REASONS = [
  'social_too_short',
  'social_quote_missing_text',
] as const;
export type AuthorDevelopmentSkipReason = (typeof AUTHOR_DEVELOPMENT_SKIP_REASONS)[number];

/** Same too_short threshold as classify: visible body shorter with no quote → not author. */
export const SOCIAL_TOO_SHORT_MAX_CHARS = 12;

function visibleTextWithoutUrls(text: string): string {
  return text
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\bt\.co\/\S+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Primary too short with no quote body, or quote post missing quoted text → skip authorDevelopment. */
export function resolveAuthorDevelopmentSkipReason(
  social:
    | Partial<Pick<FeedItemSocialMeta, 'postType' | 'quality' | 'quotedText' | 'authoredText'>>
    | null
    | undefined,
): AuthorDevelopmentSkipReason | null {
  if (!social) return null;
  const quoted = String(social.quotedText ?? '').trim();
  if (social.postType === 'quote' && !quoted) return 'social_quote_missing_text';
  if (quoted) return null;
  if (social.quality === 'too_short') return 'social_too_short';
  const authoredVisible = visibleTextWithoutUrls(String(social.authoredText ?? '')).trim();
  if (authoredVisible.length > 0 && authoredVisible.length < SOCIAL_TOO_SHORT_MAX_CHARS) {
    return 'social_too_short';
  }
  return null;
}

function normalizePostType(value: unknown, text: string): SocialPostType {
  if (SOCIAL_POST_TYPES.includes(value as SocialPostType)) {
    return value as SocialPostType;
  }
  if (/^\s*RT\s+@[^:]+:/i.test(text)) return 'repost';
  return 'unknown';
}

function compactScreenName(value: unknown): string {
  return String(value ?? '').replace(/^@/, '').trim().slice(0, 64);
}

function uniqueUrls(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const url = String(value ?? '').trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push(url.slice(0, 2048));
    if (out.length >= 10) break;
  }
  return out;
}

function normalizeComparableText(value: unknown): string {
  return visibleTextWithoutUrls(String(value ?? ''))
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+$/gu, '')
    .trim();
}

function normalizeLinkPreviews(value: unknown): SocialLinkPreview[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: SocialLinkPreview[] = [];
  for (const raw of value) {
    const row = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    const url = String(row.url ?? '').trim().slice(0, 2048);
    const title = String(row.title ?? '').trim().slice(0, 500);
    const description = String(row.description ?? '').trim().slice(0, 2000);
    const providerName = String(row.providerName ?? '').trim().slice(0, 200);
    const key = `${url}\n${title}\n${description}`;
    if (!key.trim() || seen.has(key)) continue;
    seen.add(key);
    out.push({ url, title, description, providerName });
    if (out.length >= 4) break;
  }
  return out;
}

function isPreviewDerivedText(authoredText: string, previews: SocialLinkPreview[]): boolean {
  const authored = normalizeComparableText(authoredText);
  if (!authored || !previews.length) return false;
  return previews.some((preview) => {
    const candidates = [preview.title, preview.description]
      .map(normalizeComparableText)
      .filter(Boolean);
    return candidates.some(
      (candidate) =>
        authored === candidate ||
        authored.startsWith(`${candidate}:`) ||
        authored.startsWith(`${candidate} -`) ||
        candidate.startsWith(`${authored}:`) ||
        candidate.startsWith(`${authored} -`),
    );
  });
}

export function classifySocialFeedItem(input: {
  platform: string;
  postId: string;
  title: string;
  summary: string;
  sourceScreenName?: string;
  social?: FeedItemSocialMetaInput | null;
}): FeedItemSocialMeta {
  const fallbackText = `${input.title ?? ''}\n${input.summary ?? ''}`.trim();
  const authoredText = String(input.social?.authoredText ?? fallbackText).trim().slice(0, 50000);
  const quotedText = String(input.social?.quotedText ?? '').trim().slice(0, 50000);
  const text = authoredText || fallbackText;
  const visibleText = visibleTextWithoutUrls(text);
  const expandedUrls = uniqueUrls(input.social?.expandedUrls);
  const linkPreviews = normalizeLinkPreviews(input.social?.linkPreviews);
  const hasUrl = expandedUrls.length > 0 || /https?:\/\/\S+|\bt\.co\/\S+/i.test(text);
  const hasMedia = input.social?.hasMedia === true;
  const postType = normalizePostType(input.social?.postType, text);
  const authorScreenName =
    compactScreenName(input.social?.authorScreenName) || compactScreenName(input.sourceScreenName);

  let quality: SocialItemQuality = 'normal';
  let skipReason = '';
  if (postType === 'repost') {
    quality = 'repost_only';
    skipReason = 'social_repost_only';
  } else if (visibleText.length < 8 && hasUrl) {
    quality = 'link_only';
    skipReason = 'social_link_only';
  } else if (visibleText.length < 8 && hasMedia) {
    quality = 'media_only';
    skipReason = 'social_media_only';
  } else if (visibleText.length < SOCIAL_TOO_SHORT_MAX_CHARS) {
    quality = 'too_short';
    skipReason = 'social_too_short';
  }

  let semanticEligible = quality === 'normal';
  let contentRole: SocialContentRole = 'unknown';
  if (postType === 'repost') contentRole = 'repost';
  else if (postType === 'quote') contentRole = 'quote';
  else if (postType === 'reply') contentRole = 'reply';
  else if (!visibleText && hasMedia) contentRole = 'media_only';
  else if (!visibleText && hasUrl) contentRole = 'shared_link';
  else if (hasUrl && isPreviewDerivedText(authoredText, linkPreviews)) contentRole = 'shared_link';
  else if (hasUrl) contentRole = 'authored_with_link';
  else if (visibleText) contentRole = 'authored_text';
  if (contentRole === 'shared_link') semanticEligible = false;
  const authorSkip = resolveAuthorDevelopmentSkipReason({
    postType,
    quality,
    quotedText,
    authoredText,
  });
  if (authorSkip === 'social_quote_missing_text') {
    skipReason = 'social_quote_missing_text';
  }
  const sourceFeedEligible =
    !authorSkip &&
    (contentRole === 'shared_link' ||
      (quality !== 'link_only' && quality !== 'media_only' && quality !== 'repost_only'));

  return {
    platform: String(input.social?.platform ?? input.platform ?? '').trim().toLowerCase().slice(0, 32),
    postId: String(input.social?.postId ?? input.postId ?? '').trim().slice(0, 64),
    postType,
    authorScreenName,
    referencedAuthorScreenName: compactScreenName(input.social?.referencedAuthorScreenName),
    hasMedia,
    expandedUrls,
    quality,
    semanticEligible,
    sourceFeedEligible,
    skipReason,
    authoredText,
    quotedText,
    linkPreviews,
    contentRole,
  };
}

export function isSocialItemSourceFeedEligible(
  social: Partial<FeedItemSocialMeta> | null | undefined,
  filtered: boolean,
): boolean {
  if (!filtered) return true;
  if (!social) return true;
  return social.sourceFeedEligible !== false;
}
