import { Injectable } from '@nestjs/common';
import type { SocialPlatform } from '../../social-platform';
import type {
  SocialUpstream,
  SocialUpstreamFetchQuery,
  SocialUpstreamFetchResult,
} from './social-upstream';

/**
 * Non-production upstream stub for tests / DI swap demos.
 * Do not register as SOCIAL_UPSTREAM in SourcesModule unless deliberately testing.
 */
@Injectable()
export class StubSocialUpstream implements SocialUpstream {
  readonly id = 'stub';

  isConfigured(): boolean {
    return false;
  }

  supportsPlatform(_platform: SocialPlatform): boolean {
    return false;
  }

  async fetchPosts(_query: SocialUpstreamFetchQuery): Promise<SocialUpstreamFetchResult> {
    throw new Error('stub_social_upstream_not_for_production');
  }
}
