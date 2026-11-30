import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { SOCIAL_PLATFORM, socialProfileUrl, type SocialPlatform } from './social-platform';
import { TwidataXService } from '../twidata/twidata-x.service';
import { TwidataClient } from '../twidata/twidata.client';
import { TwidataHttpError } from '../twidata/twidata.errors';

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
  constructor(
    private readonly twidata: TwidataClient,
    private readonly x: TwidataXService,
  ) {}

  async resolveByScreenName(screenNameRaw: string): Promise<ResolvedSocialUser> {
    const screenName = screenNameRaw.replace(/^@/, '').trim();
    if (!screenName) {
      throw new BadRequestException('invalid_screen_name');
    }
    if (!this.twidata.isConfigured()) {
      throw new ServiceUnavailableException('twidata_api_key_missing');
    }

    try {
      const user = await this.x.resolveUser(screenName);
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
      if (e instanceof TwidataHttpError && e.status === 404) {
        throw new ServiceUnavailableException('social_user_not_found');
      }
      const msg = e instanceof Error ? e.message : String(e);
      if (msg === 'social_user_not_found' || msg === 'twidata_api_key_missing') {
        throw new ServiceUnavailableException(msg);
      }
      throw new ServiceUnavailableException(`x_resolve_failed:${msg.slice(0, 200)}`);
    }
  }
}
