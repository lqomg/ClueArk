import { Injectable } from '@nestjs/common';
import { SOCIAL_PLATFORM, socialProfileUrl } from '../../social-platform';
import {
  defaultPickNewerPostId,
  type SocialPlatformHandler,
} from './social-platform.handler';

@Injectable()
export class TruthSocialPlatformHandler implements SocialPlatformHandler {
  readonly platform = SOCIAL_PLATFORM.TRUTHSOCIAL;

  profileUrl(screenName: string): string {
    return socialProfileUrl(SOCIAL_PLATFORM.TRUTHSOCIAL, screenName);
  }

  pickNewerPostId(current: string | null | undefined, candidate: string): string {
    return defaultPickNewerPostId(current, candidate);
  }
}
