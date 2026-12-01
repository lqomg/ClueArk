import { Injectable } from '@nestjs/common';
import { TwidataClient } from './twidata.client';
import { TwidataHttpError } from './twidata.errors';
import type { TwidataSearchOrTimelineResponse, TwidataTweet, TwidataUser } from './twidata.types';

export type TwidataResolvedXUser = {
  userId: string;
  screenName: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string;
  protected: boolean;
};

@Injectable()
export class TwidataXService {
  constructor(private readonly client: TwidataClient) {}

  async resolveUser(usernameOrId: string): Promise<TwidataResolvedXUser> {
    const key = usernameOrId.replace(/^@/, '').trim();
    try {
      const user = await this.client.getJson<TwidataUser>(
        `/twitter/user/${encodeURIComponent(key)}`,
      );
      const userId = String(user.id_str ?? user.id ?? '').trim();
      if (!userId || !/^\d+$/.test(userId)) {
        throw new Error('social_user_not_found');
      }
      const screenName = String(user.screen_name ?? key).replace(/^@/, '').trim() || key;
      return {
        userId,
        screenName,
        displayName: String(user.name ?? screenName).trim() || screenName,
        avatarUrl: user.profile_image_url_https?.trim() || null,
        bio: String(user.description ?? '').trim(),
        protected: Boolean(user.protected),
      };
    } catch (e) {
      if (e instanceof TwidataHttpError && (e.status === 404 || e.status === 400)) {
        throw new Error('social_user_not_found');
      }
      throw e;
    }
  }

  /**
   * Incremental fetch prefers search + since_id (empty results do not consume quota).
   * Without sinceId, pull Latest pages up to maxItems.
   */
  async fetchUserTweets(input: {
    screenName: string;
    sinceId?: string | null;
    maxItems: number;
    excludeReplies?: boolean;
  }): Promise<TwidataTweet[]> {
    const screen = input.screenName.replace(/^@/, '').trim();
    const excludeReplies = input.excludeReplies !== false;
    const since = (input.sinceId ?? '').trim();
    const parts = [`from:${screen}`];
    if (excludeReplies) parts.push('-filter:replies');
    if (since && /^\d+$/.test(since)) parts.push(`since_id:${since}`);

    const out: TwidataTweet[] = [];
    let cursor: string | undefined;
    const pageLimit = Math.max(1, Math.ceil(input.maxItems / 20));

    for (let page = 0; page < pageLimit && out.length < input.maxItems; page++) {
      const data = await this.client.getJson<TwidataSearchOrTimelineResponse>('/twitter/search', {
        query: parts.join(' '),
        type: 'Latest',
        cursor,
      });
      const batch = Array.isArray(data.tweets) ? data.tweets : [];
      if (!batch.length) break;
      for (const t of batch) {
        out.push(t);
        if (out.length >= input.maxItems) break;
      }
      const next = typeof data.next_cursor === 'string' ? data.next_cursor.trim() : '';
      if (!next || since) break; // One incremental page is usually enough; paginate on first scan
      cursor = next;
    }

    return out;
  }

  /** Fallback when search is always empty for shadow-banned accounts: user timeline */
  async fetchUserTimeline(input: {
    userId: string;
    maxItems: number;
    includeReplies?: boolean;
  }): Promise<TwidataTweet[]> {
    const path = input.includeReplies
      ? `/twitter/user/${encodeURIComponent(input.userId)}/tweets-and-replies`
      : `/twitter/user/${encodeURIComponent(input.userId)}/tweets`;
    const out: TwidataTweet[] = [];
    let cursor: string | undefined;
    const pageLimit = Math.max(1, Math.ceil(input.maxItems / 20));
    for (let page = 0; page < pageLimit && out.length < input.maxItems; page++) {
      const data = await this.client.getJson<TwidataSearchOrTimelineResponse>(path, { cursor });
      const batch = Array.isArray(data.tweets) ? data.tweets : [];
      if (!batch.length) break;
      for (const t of batch) {
        out.push(t);
        if (out.length >= input.maxItems) break;
      }
      const next = typeof data.next_cursor === 'string' ? data.next_cursor.trim() : '';
      if (!next) break;
      cursor = next;
    }
    return out;
  }
}
