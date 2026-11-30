import type { SocialIngestItemDto } from '../../../feed-items/dto/social-ingest.dto';
import type { SocialPlatform } from '../../social-platform';

export type SocialUpstreamFetchQuery = {
  platform: SocialPlatform;
  userId: string;
  screenName: string;
  sinceId: string | null;
  maxItems: number;
};

export type SocialUpstreamFetchResult = {
  items: SocialIngestItemDto[];
  fetched: number;
  meta?: Record<string, unknown>;
};

/**
 * Protocol adapter for social APIs (Twidata today; swap via DI token).
 * Platform differences (X vs Truth) stay in SocialPlatformHandler + upstream branching.
 */
export interface SocialUpstream {
  readonly id: string;

  isConfigured(): boolean;

  supportsPlatform(platform: SocialPlatform): boolean;

  fetchPosts(query: SocialUpstreamFetchQuery): Promise<SocialUpstreamFetchResult>;
}

export const SOCIAL_UPSTREAM = Symbol('SOCIAL_UPSTREAM');
