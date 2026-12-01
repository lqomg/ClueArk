import { Injectable } from '@nestjs/common';
import { TweetApiClient } from './tweetapi.client';
import { TweetApiHttpError } from './tweetapi.errors';
import type {
  TweetApiTweet,
  TweetApiTweetsResponse,
  TweetApiUserResponse,
} from './tweetapi.types';

export type TweetApiResolvedXUser = {
  userId: string;
  screenName: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string;
  protected: boolean;
};

@Injectable()
export class TweetApiXService {
  constructor(private readonly client: TweetApiClient) {}

  async resolveUser(usernameOrId: string): Promise<TweetApiResolvedXUser> {
    const key = usernameOrId.replace(/^@/, '').trim();
    try {
      const res = await this.client.getJson<TweetApiUserResponse>('/tw-v2/user/by-username', {
        username: key,
      });
      const user = res.data;
      const userId = String(user?.id ?? '').trim();
      if (!userId || !/^\d+$/.test(userId)) {
        throw new Error('social_user_not_found');
      }
      const screenName = String(user?.username ?? key).replace(/^@/, '').trim() || key;
      return {
        userId,
        screenName,
        displayName: String(user?.name ?? screenName).trim() || screenName,
        avatarUrl: typeof user?.avatar === 'string' ? user.avatar.trim() || null : null,
        bio: String(user?.bio ?? '').trim(),
        protected: Boolean(user?.isProtected),
      };
    } catch (e) {
      if (e instanceof TweetApiHttpError && (e.status === 404 || e.status === 400)) {
        throw new Error('social_user_not_found');
      }
      throw e;
    }
  }

  /**
   * Incremental fetch prefers search + since_id.
   * Note: TweetAPI bills empty results (unlike Twidata).
   */
  async fetchUserTweets(input: {
    screenName: string;
    sinceId?: string | null;
    maxItems: number;
    excludeReplies?: boolean;
  }): Promise<TweetApiTweet[]> {
    const screen = input.screenName.replace(/^@/, '').trim();
    const excludeReplies = input.excludeReplies !== false;
    const since = (input.sinceId ?? '').trim();
    const parts = [`from:${screen}`];
    if (excludeReplies) parts.push('-filter:replies');
    if (since && /^\d+$/.test(since)) parts.push(`since_id:${since}`);

    const out: TweetApiTweet[] = [];
    let cursor: string | undefined;
    const pageLimit = Math.max(1, Math.ceil(input.maxItems / 20));

    for (let page = 0; page < pageLimit && out.length < input.maxItems; page++) {
      const data = await this.client.getJson<TweetApiTweetsResponse>('/tw-v2/search', {
        query: parts.join(' '),
        type: 'Latest',
        cursor,
      });
      const batch = Array.isArray(data.data) ? data.data : [];
      if (!batch.length) break;
      for (const t of batch) {
        out.push(t);
        if (out.length >= input.maxItems) break;
      }
      const next =
        typeof data.pagination?.nextCursor === 'string' ? data.pagination.nextCursor.trim() : '';
      if (!next || since) break;
      cursor = next;
    }

    return out;
  }

  /** Fallback when search is empty: user timeline by userId. */
  async fetchUserTimeline(input: {
    userId: string;
    maxItems: number;
    includeReplies?: boolean;
  }): Promise<TweetApiTweet[]> {
    const path = input.includeReplies ? '/tw-v2/user/tweets-and-replies' : '/tw-v2/user/tweets';
    const out: TweetApiTweet[] = [];
    let cursor: string | undefined;
    const pageLimit = Math.max(1, Math.ceil(input.maxItems / 20));
    for (let page = 0; page < pageLimit && out.length < input.maxItems; page++) {
      const data = await this.client.getJson<TweetApiTweetsResponse>(path, {
        userId: input.userId,
        cursor,
      });
      const batch = Array.isArray(data.data) ? data.data : [];
      if (!batch.length) break;
      for (const t of batch) {
        out.push(t);
        if (out.length >= input.maxItems) break;
      }
      const next =
        typeof data.pagination?.nextCursor === 'string' ? data.pagination.nextCursor.trim() : '';
      if (!next) break;
      cursor = next;
    }
    return out;
  }
}
