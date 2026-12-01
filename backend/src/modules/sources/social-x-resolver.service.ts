import { BadRequestException, Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { SOCIAL_PLATFORM, socialProfileUrl, type SocialPlatform } from './social-platform';
import { SOCIAL_UPSTREAM, type SocialUpstream } from './adapters/social/social-upstream';

export type ResolvedSocialUser = {
  platform: SocialPlatform;
  userId: string;
  screenName: string;
  displayName: string;
  avatarUrl: string | null;
  profileUrl: string;
  bio: string;
  newestPostAt: string | null;
};

@Injectable()
export class SocialXResolverService {
  constructor(@Inject(SOCIAL_UPSTREAM) private readonly upstream: SocialUpstream) {}

  async resolveByScreenName(screenNameRaw: string): Promise<ResolvedSocialUser> {
    const screenName = screenNameRaw.replace(/^@/, '').trim();
    if (!screenName) {
      throw new BadRequestException('invalid_screen_name');
    }
    if (!this.upstream.isConfigured()) {
      throw new ServiceUnavailableException(`${this.upstream.id}_api_key_missing`);
    }

    try {
      const user = await this.upstream.resolveXUser(screenName);
      if (user.protected) {
        throw new BadRequestException('x_user_protected');
      }
      return {
        platform: SOCIAL_PLATFORM.X,
        userId: user.userId,
        screenName: user.screenName,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
        profileUrl: socialProfileUrl(SOCIAL_PLATFORM.X, user.screenName),
        bio: user.bio,
        newestPostAt: null,
      };
    } catch (e) {
      if (e instanceof BadRequestException || e instanceof ServiceUnavailableException) throw e;
      const msg = e instanceof Error ? e.message : String(e);
      if (
        msg === 'social_user_not_found' ||
        msg === 'twidata_api_key_missing' ||
        msg === 'tweetapi_api_key_missing'
      ) {
        throw new ServiceUnavailableException(msg);
      }
      throw new ServiceUnavailableException(`x_resolve_failed:${msg.slice(0, 200)}`);
    }
  }
}
