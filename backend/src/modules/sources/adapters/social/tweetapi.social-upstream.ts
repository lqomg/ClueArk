import { Injectable } from '@nestjs/common';
import { LoggerService } from '../../../logger';
import { mapTweetApiTweetsToIngestItems } from '../../../tweetapi/social-fetch.mapper';
import { TweetApiClient } from '../../../tweetapi/tweetapi.client';
import { TweetApiXService } from '../../../tweetapi/tweetapi-x.service';
import { SOCIAL_PLATFORM, type SocialPlatform } from '../../social-platform';
import type {
  SocialUpstream,
  SocialUpstreamFetchQuery,
  SocialUpstreamFetchResult,
  SocialUpstreamResolvedXUser,
} from './social-upstream';

@Injectable()
export class TweetApiSocialUpstream implements SocialUpstream {
  readonly id = 'tweetapi';
  private readonly logger: LoggerService;

  constructor(
    private readonly client: TweetApiClient,
    private readonly x: TweetApiXService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(TweetApiSocialUpstream.name);
  }

  isConfigured(): boolean {
    return this.client.isConfigured();
  }

  supportsPlatform(platform: SocialPlatform): boolean {
    return platform === SOCIAL_PLATFORM.X;
  }

  async resolveXUser(screenName: string): Promise<SocialUpstreamResolvedXUser> {
    if (!this.isConfigured()) {
      throw new Error('tweetapi_api_key_missing');
    }
    return this.x.resolveUser(screenName);
  }

  async fetchPosts(query: SocialUpstreamFetchQuery): Promise<SocialUpstreamFetchResult> {
    if (!this.isConfigured()) {
      throw new Error('tweetapi_api_key_missing');
    }
    if (query.platform !== SOCIAL_PLATFORM.X) {
      throw new Error(
        `social_upstream_unsupported_platform platform=${query.platform} upstream=${this.id}`,
      );
    }
    return this.fetchX(query);
  }

  private async fetchX(query: SocialUpstreamFetchQuery): Promise<SocialUpstreamFetchResult> {
    const screenName = query.screenName.replace(/^@/, '').trim();
    const sinceId = (query.sinceId ?? '').trim() || null;
    let tweets = await this.x.fetchUserTweets({
      screenName,
      sinceId,
      maxItems: query.maxItems,
    });
    if (!tweets.length && !sinceId) {
      this.logger.warn(
        `event=tweetapi_x_search_empty_fallback_timeline userId=${query.userId} screen=${screenName}`,
      );
      tweets = await this.x.fetchUserTimeline({
        userId: query.userId,
        maxItems: query.maxItems,
      });
    }
    const items = mapTweetApiTweetsToIngestItems(tweets, screenName);
    return {
      items,
      fetched: tweets.length,
      meta: { platform: SOCIAL_PLATFORM.X, upstream: this.id },
    };
  }
}
