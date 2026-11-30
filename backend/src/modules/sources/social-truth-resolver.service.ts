import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { SOCIAL_PLATFORM, type SocialPlatform } from './social-platform';
import {
  isTruthTrumpScreenName,
  normalizeTruthScreenName,
  TRUTH_TRUMP_PROFILE_URL,
  TRUTH_TRUMP_SCREEN_NAME,
  TRUTH_TRUMP_USER_ID,
} from '../twidata/truth-trump.constants';
import { TwidataClient } from '../twidata/twidata.client';
import { TwidataTruthService } from '../twidata/twidata-truth.service';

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
export class SocialTruthResolverService {
  constructor(
    private readonly twidata: TwidataClient,
    private readonly truth: TwidataTruthService,
  ) {}

  async resolveByScreenName(screenNameRaw: string): Promise<ResolvedSocialUser> {
    const screenName = normalizeTruthScreenName(screenNameRaw);
    if (!screenName) {
      throw new BadRequestException('invalid_screen_name');
    }
    if (!isTruthTrumpScreenName(screenName)) {
      throw new BadRequestException('truthsocial_only_trump');
    }
    if (!this.twidata.isConfigured()) {
      throw new ServiceUnavailableException('twidata_api_key_missing');
    }

    let newestPostAt: string | null = null;
    try {
      const meta = await this.truth.meta();
      if (typeof meta.latestPublishedAt === 'string' && meta.latestPublishedAt.trim()) {
        const d = new Date(meta.latestPublishedAt);
        if (!Number.isNaN(d.getTime())) newestPostAt = d.toISOString();
      }
    } catch {
      // meta failure does not block source create: account is product hard-coded
    }

    return {
      platform: SOCIAL_PLATFORM.TRUTHSOCIAL,
      userId: TRUTH_TRUMP_USER_ID,
      screenName: TRUTH_TRUMP_SCREEN_NAME,
      displayName: 'Donald J. Trump',
      avatarUrl: null,
      profileUrl: TRUTH_TRUMP_PROFILE_URL,
      bio: '',
      newestPostAt,
    };
  }
}
