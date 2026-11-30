import { randomUUID } from 'crypto';
import type { SocialIngestBodyDto, SocialIngestItemDto } from '../feed-items/dto/social-ingest.dto';
import type { SocialPostType } from '../feed-items/feed-social-classification.util';
import { SOCIAL_PLATFORM } from '../sources/social-platform';
import { TRUTH_TRUMP_SCREEN_NAME } from './truth-trump.constants';
import type { TwidataTruthPost, TwidataTweet } from './twidata.types';

function tweetId(t: TwidataTweet): string {
  return String(t.id_str ?? t.id ?? '').trim();
}

function tweetText(t: TwidataTweet): string {
  const full = typeof t.full_text === 'string' ? t.full_text : '';
  const text = typeof t.text === 'string' ? t.text : '';
  return (full || text || '').trim();
}

function mediaUrlsFromTweet(t: TwidataTweet): string[] {
  const medias = [
    ...(t.extended_entities?.media ?? []),
    ...(t.entities?.media ?? []),
  ];
  const urls: string[] = [];
  for (const m of medias) {
    const u = (m.media_url_https || m.media_url || '').trim();
    if (u.startsWith('http') && !urls.includes(u)) urls.push(u);
    if (urls.length >= 4) break;
  }
  return urls;
}

function expandedUrlsFromTweet(t: TwidataTweet): string[] {
  const urls = (t.entities?.urls ?? [])
    .map((u) => (u.expanded_url || u.url || '').trim())
    .filter((u) => u.startsWith('http'));
  return [...new Set(urls)].slice(0, 10);
}

function classifyXPostType(t: TwidataTweet): {
  postType: SocialPostType;
  quotedText?: string;
  referencedAuthorScreenName?: string;
  authoredText: string;
} {
  const rt = t.retweeted_status;
  if (rt) {
    return {
      postType: 'repost',
      authoredText: tweetText(rt) || tweetText(t),
      referencedAuthorScreenName: rt.user?.screen_name?.replace(/^@/, ''),
      quotedText: undefined,
    };
  }
  if (t.is_quote_status && t.quoted_status) {
    return {
      postType: 'quote',
      authoredText: tweetText(t),
      quotedText: tweetText(t.quoted_status),
      referencedAuthorScreenName: t.quoted_status.user?.screen_name?.replace(/^@/, ''),
    };
  }
  if (t.in_reply_to_status_id_str || t.in_reply_to_screen_name) {
    return {
      postType: 'reply',
      authoredText: tweetText(t),
      referencedAuthorScreenName: t.in_reply_to_screen_name?.replace(/^@/, '') || undefined,
    };
  }
  return { postType: 'original', authoredText: tweetText(t) };
}

function mapTruthPostType(raw: string | undefined): SocialPostType {
  const k = (raw ?? '').trim().toLowerCase();
  if (k === 'repost' || k === 'reblog' || k === 'retweet') return 'repost';
  if (k === 'quote') return 'quote';
  if (k === 'reply') return 'reply';
  if (k === 'original' || k === 'status' || !k) return 'original';
  return 'unknown';
}

export function mapXTweetsToIngestItems(
  tweets: TwidataTweet[],
  screenName: string,
): SocialIngestItemDto[] {
  const sn = screenName.replace(/^@/, '').trim();
  const items: SocialIngestItemDto[] = [];
  for (const t of tweets) {
    const id = tweetId(t);
    if (!id || !/^\d+$/.test(id)) continue;
    const classified = classifyXPostType(t);
    const text = classified.authoredText || tweetText(t);
    const mediaUrls = mediaUrlsFromTweet(t);
    const title = (text || (mediaUrls.length ? '[media]' : '')).slice(0, 500);
    if (!title && !text) continue;
    const publishedAt = t.tweet_created_at || t.created_at || undefined;
    items.push({
      link: `https://x.com/${encodeURIComponent(sn || t.user?.screen_name || 'i')}/status/${id}`,
      title,
      summary: text || title,
      publishedAt: publishedAt ? new Date(publishedAt).toISOString() : undefined,
      guid: id,
      mediaUrls,
      social: {
        platform: SOCIAL_PLATFORM.X,
        postId: id,
        postType: classified.postType,
        authorScreenName: (t.user?.screen_name || sn).replace(/^@/, ''),
        referencedAuthorScreenName: classified.referencedAuthorScreenName,
        hasMedia: mediaUrls.length > 0,
        expandedUrls: expandedUrlsFromTweet(t),
        authoredText: classified.authoredText || text,
        quotedText: classified.quotedText ?? '',
        linkPreviews: [],
      },
    });
  }
  return items;
}

export function mapTruthPostsToIngestItems(posts: TwidataTruthPost[]): SocialIngestItemDto[] {
  const items: SocialIngestItemDto[] = [];
  for (const p of posts) {
    if (p.removed) continue;
    const id = String(p.originalId ?? '').trim();
    if (!id || !/^\d+$/.test(id)) continue;
    const mediaUrls = (p.media ?? [])
      .map((m) => (m.url ?? '').trim())
      .filter((u) => u.startsWith('http'))
      .slice(0, 4);
    const text = (p.text ?? '').trim();
    const titleRaw = (p.title ?? '').trim();
    const title = (text || titleRaw || (mediaUrls.length ? '[media]' : '')).slice(0, 500);
    if (!title) continue;
    const link =
      (p.originalUrl ?? '').trim() ||
      `https://truthsocial.com/@${TRUTH_TRUMP_SCREEN_NAME}/${id}`;
    items.push({
      link,
      title,
      summary: text || title,
      publishedAt: p.publishedAt ? new Date(p.publishedAt).toISOString() : undefined,
      guid: id,
      mediaUrls,
      social: {
        platform: SOCIAL_PLATFORM.TRUTHSOCIAL,
        postId: id,
        postType: mapTruthPostType(p.postType),
        authorScreenName: TRUTH_TRUMP_SCREEN_NAME,
        hasMedia: mediaUrls.length > 0,
        expandedUrls: [],
        authoredText: text || title,
        quotedText: '',
        linkPreviews: [],
      },
    });
  }
  return items;
}

export function buildSocialIngestBody(
  sourceId: string,
  items: SocialIngestItemDto[],
): SocialIngestBodyDto {
  return {
    sourceId,
    fetchRunId: randomUUID(),
    fetchedAt: new Date().toISOString(),
    items,
  };
}

export function maxPostId(ids: string[]): string | null {
  let best: string | null = null;
  for (const id of ids) {
    const s = id.trim();
    if (!/^\d+$/.test(s)) continue;
    if (!best) {
      best = s;
      continue;
    }
    try {
      if (BigInt(s) > BigInt(best)) best = s;
    } catch {
      /* ignore */
    }
  }
  return best;
}
