import { Injectable } from '@nestjs/common';
import { LoggerService } from '../../../logger';
import {
  mapTruthPostsToIngestItems,
  mapXTweetsToIngestItems,
} from '../../../twidata/social-fetch.mapper';
import {
  isTruthTrumpScreenName,
  TRUTH_TRUMP_SCREEN_NAME,
  TRUTH_TRUMP_USER_ID,
} from '../../../twidata/truth-trump.constants';
import { TwidataClient } from '../../../twidata/twidata.client';
import { TwidataTruthService } from '../../../twidata/twidata-truth.service';
import { TwidataXService } from '../../../twidata/twidata-x.service';
import { SOCIAL_PLATFORM, type SocialPlatform } from '../../social-platform';
import type {
  SocialUpstream,
  SocialUpstreamFetchQuery,
  SocialUpstreamFetchResult,
  SocialUpstreamResolvedXUser,
} from './social-upstream';

@Injectable()
export class TwidataSocialUpstream implements SocialUpstream {
  readonly id = 'twidata';
  private readonly logger: LoggerService;

  constructor(
    private readonly client: TwidataClient,
    private readonly x: TwidataXService,
    private readonly truth: TwidataTruthService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(TwidataSocialUpstream.name);
  }

  isConfigured(): boolean {
    return this.client.isConfigured();
  }

  supportsPlatform(platform: SocialPlatform): boolean {
    return platform === SOCIAL_PLATFORM.X || platform === SOCIAL_PLATFORM.TRUTHSOCIAL;
  }

  async resolveXUser(screenName: string): Promise<SocialUpstreamResolvedXUser> {
    if (!this.isConfigured()) {
      throw new Error('twidata_api_key_missing');
    }
    return this.x.resolveUser(screenName);
  }

  async fetchPosts(query: SocialUpstreamFetchQuery): Promise<SocialUpstreamFetchResult> {
    if (!this.isConfigured()) {
      throw new Error('twidata_api_key_missing');
    }
    if (query.platform === SOCIAL_PLATFORM.TRUTHSOCIAL) {
      return this.fetchTruth(query);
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
        `event=twidata_x_search_empty_fallback_timeline userId=${query.userId} screen=${screenName}`,
      );
      tweets = await this.x.fetchUserTimeline({
        userId: query.userId,
        maxItems: query.maxItems,
      });
    }
    const items = mapXTweetsToIngestItems(tweets, screenName);
    return {
      items,
      fetched: tweets.length,
      meta: { platform: SOCIAL_PLATFORM.X },
    };
  }

  private async fetchTruth(query: SocialUpstreamFetchQuery): Promise<SocialUpstreamFetchResult> {
    const sn = (query.screenName || '').replace(/^@/, '').trim();
    if (!isTruthTrumpScreenName(sn) && query.userId !== TRUTH_TRUMP_USER_ID) {
      throw new Error(`truthsocial_only_trump: got @${sn || query.userId}`);
    }
    const sinceId = (query.sinceId ?? '').trim() || null;
    const posts = await this.truth.fetchTrumpPosts({ sinceId, maxItems: query.maxItems });
    const items = mapTruthPostsToIngestItems(posts);
    return {
      items,
      fetched: posts.length,
      meta: { platform: SOCIAL_PLATFORM.TRUTHSOCIAL, account: TRUTH_TRUMP_SCREEN_NAME },
    };
  }
}
