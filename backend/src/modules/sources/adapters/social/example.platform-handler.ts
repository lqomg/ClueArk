import type { SocialPlatform } from '../../social-platform';
import {
  defaultPickNewerPostId,
  type SocialPlatformHandler,
} from './social-platform.handler';

/**
 * Template for adding a social platform under kind=social.
 *
 * Steps:
 * 1. Add the platform string to SOCIAL_PLATFORM / SOCIAL_PLATFORMS in social-platform.ts
 * 2. Implement SocialPlatformHandler (copy this file)
 * 3. Register the handler in SourcesModule SOCIAL_PLATFORM_HANDLERS factory
 * 4. Extend SocialUpstream.supportsPlatform + fetchPosts (or add upstream methods)
 * 5. Update admin SOCIAL_PLATFORMS + form labels
 *
 * Do NOT register this example handler in production SourcesModule.
 */
export class ExamplePlatformHandler implements SocialPlatformHandler {
  /** Replace with a real SocialPlatform enum member once added. */
  readonly platform = 'example' as SocialPlatform;

  profileUrl(screenName: string): string {
    const sn = screenName.replace(/^@/, '').trim();
    return `https://example.invalid/@${encodeURIComponent(sn)}`;
  }

  pickNewerPostId(current: string | null | undefined, candidate: string): string {
    return defaultPickNewerPostId(current, candidate);
  }
}
