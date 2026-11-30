import { Injectable } from '@nestjs/common';
import { SOCIAL_PLATFORM } from '../../social-platform';
import { socialProfileUrl } from '../../social-platform';
import {
  defaultPickNewerPostId,
  type SocialPlatformHandler,
} from './social-platform.handler';

@Injectable()
export class XPlatformHandler implements SocialPlatformHandler {
  readonly platform = SOCIAL_PLATFORM.X;

  profileUrl(screenName: string): string {
    return socialProfileUrl(SOCIAL_PLATFORM.X, screenName);
  }

  pickNewerPostId(current: string | null | undefined, candidate: string): string {
    return defaultPickNewerPostId(current, candidate);
  }
}
