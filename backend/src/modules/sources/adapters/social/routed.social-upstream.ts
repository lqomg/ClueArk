import { Injectable } from '@nestjs/common';
import { loadSocialUpstreamVendor } from '../../../llm/llm-env.config';
import { SOCIAL_PLATFORM, type SocialPlatform } from '../../social-platform';
import type {
  SocialUpstream,
  SocialUpstreamFetchQuery,
  SocialUpstreamFetchResult,
  SocialUpstreamResolvedXUser,
} from './social-upstream';
import { TweetApiSocialUpstream } from './tweetapi.social-upstream';
import { TwidataSocialUpstream } from './twidata.social-upstream';

/**
 * Routes X to Twidata or TweetAPI per SOCIAL_UPSTREAM_VENDOR.
 * Truth Social always uses Twidata when that key is configured.
 */
@Injectable()
export class RoutedSocialUpstream implements SocialUpstream {
  constructor(
    private readonly twidata: TwidataSocialUpstream,
    private readonly tweetapi: TweetApiSocialUpstream,
  ) {}

  get id(): string {
    return this.xUpstream().id;
  }

  isConfigured(): boolean {
    return this.xUpstream().isConfigured();
  }

  supportsPlatform(platform: SocialPlatform): boolean {
    if (platform === SOCIAL_PLATFORM.TRUTHSOCIAL) {
      return this.twidata.isConfigured() && this.twidata.supportsPlatform(platform);
    }
    return this.xUpstream().supportsPlatform(platform);
  }

  async resolveXUser(screenName: string): Promise<SocialUpstreamResolvedXUser> {
    return this.xUpstream().resolveXUser(screenName);
  }

  async fetchPosts(query: SocialUpstreamFetchQuery): Promise<SocialUpstreamFetchResult> {
    if (query.platform === SOCIAL_PLATFORM.TRUTHSOCIAL) {
      return this.twidata.fetchPosts(query);
    }
    return this.xUpstream().fetchPosts(query);
  }

  private xUpstream(): SocialUpstream {
    return loadSocialUpstreamVendor() === 'tweetapi' ? this.tweetapi : this.twidata;
  }
}
