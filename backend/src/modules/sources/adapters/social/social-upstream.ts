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

export type SocialUpstreamResolvedXUser = {
  userId: string;
  screenName: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string;
  protected: boolean;
};

/**
 * Protocol adapter for social APIs (Twidata / TweetAPI; select via SOCIAL_UPSTREAM_VENDOR).
 * Platform differences (X vs Truth) stay in SocialPlatformHandler + upstream branching.
 */
export interface SocialUpstream {
  readonly id: string;

  isConfigured(): boolean;

  supportsPlatform(platform: SocialPlatform): boolean;

  /** Resolve public X profile by screen name (no leading @). */
  resolveXUser(screenName: string): Promise<SocialUpstreamResolvedXUser>;

  fetchPosts(query: SocialUpstreamFetchQuery): Promise<SocialUpstreamFetchResult>;
}

export const SOCIAL_UPSTREAM = Symbol('SOCIAL_UPSTREAM');
