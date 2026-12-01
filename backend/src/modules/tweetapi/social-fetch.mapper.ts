import type { SocialIngestItemDto } from '../feed-items/dto/social-ingest.dto';
import type { SocialPostType } from '../feed-items/feed-social-classification.util';
import { SOCIAL_PLATFORM } from '../sources/social-platform';
import type { TweetApiTweet } from './tweetapi.types';

function tweetId(t: TweetApiTweet): string {
  return String(t.id ?? '').trim();
}

function tweetText(t: TweetApiTweet): string {
  const full = typeof t.fullText === 'string' ? t.fullText : '';
  const text = typeof t.text === 'string' ? t.text : '';
  return (full || text || '').trim();
}

function mediaUrlsFromTweet(t: TweetApiTweet): string[] {
  const medias = Array.isArray(t.media) ? t.media : [];
  const urls: string[] = [];
  for (const m of medias) {
    const u = (m.url || m.thumbnailUrl || '').trim();
    if (u.startsWith('http') && !urls.includes(u)) urls.push(u);
    if (urls.length >= 4) break;
  }
  return urls;
}

function expandedUrlsFromTweet(t: TweetApiTweet): string[] {
  const raw = Array.isArray(t.urls) ? t.urls : [];
  const urls: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string') {
      const u = item.trim();
      if (u.startsWith('http')) urls.push(u);
      continue;
    }
    const u = (item.expandedUrl || item.url || '').trim();
    if (u.startsWith('http')) urls.push(u);
  }
  return [...new Set(urls)].slice(0, 10);
}

function replyScreenName(t: TweetApiTweet): string | undefined {
  const sn =
    t.replyTo?.username?.replace(/^@/, '').trim() ||
    t.replyTo?.screenName?.replace(/^@/, '').trim() ||
    '';
  return sn || undefined;
}

function classifyXPostType(t: TweetApiTweet): {
  postType: SocialPostType;
  quotedText?: string;
  referencedAuthorScreenName?: string;
  authoredText: string;
} {
  const type = String(t.type ?? '')
    .trim()
    .toLowerCase();
  const rt = t.retweetedTweet;
  if (rt || type === 'retweet' || type === 'repost') {
    const source = rt ?? t;
    return {
      postType: 'repost',
      authoredText: tweetText(source) || tweetText(t),
      referencedAuthorScreenName: source.author?.username?.replace(/^@/, '') || undefined,
      quotedText: undefined,
    };
  }
  if (t.quotedTweet || type === 'quote') {
    return {
      postType: 'quote',
      authoredText: tweetText(t),
      quotedText: t.quotedTweet ? tweetText(t.quotedTweet) : undefined,
      referencedAuthorScreenName: t.quotedTweet?.author?.username?.replace(/^@/, '') || undefined,
    };
  }
  if (t.replyTo || type === 'reply') {
    return {
      postType: 'reply',
      authoredText: tweetText(t),
      referencedAuthorScreenName: replyScreenName(t),
    };
  }
  return { postType: 'original', authoredText: tweetText(t) };
}

export function mapTweetApiTweetsToIngestItems(
  tweets: TweetApiTweet[],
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
    const publishedAt = t.createdAt || undefined;
    items.push({
      link: `https://x.com/${encodeURIComponent(sn || t.author?.username || 'i')}/status/${id}`,
      title,
      summary: text || title,
      publishedAt: publishedAt ? new Date(publishedAt).toISOString() : undefined,
      guid: id,
      mediaUrls,
      social: {
        platform: SOCIAL_PLATFORM.X,
        postId: id,
        postType: classified.postType,
        authorScreenName: (t.author?.username || sn).replace(/^@/, ''),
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
