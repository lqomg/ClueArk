import type { SocialPlatform } from '../../social-platform';

/**
 * Platform-specific behavior under kind=social (URL, id compare, etc.).
 * Upstream API protocol is separate — see SocialUpstream.
 */
export interface SocialPlatformHandler {
  readonly platform: SocialPlatform;

  profileUrl(screenName: string): string;

  /** Prefer newer watermark id; snowflake-style numeric strings use BigInt compare. */
  pickNewerPostId(current: string | null | undefined, candidate: string): string;
}

export const SOCIAL_PLATFORM_HANDLERS = Symbol('SOCIAL_PLATFORM_HANDLERS');

export function defaultPickNewerPostId(
  current: string | null | undefined,
  candidate: string,
): string {
  const cur = (current ?? '0').trim() || '0';
  const next = candidate.trim();
  if (!next) return cur;
  try {
    return BigInt(next) >= BigInt(cur) ? next : cur;
  } catch {
    return next;
  }
}
