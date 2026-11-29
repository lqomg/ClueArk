/** 社交信源平台（`Source.social.platform`） */
export const SOCIAL_PLATFORM = {
  X: 'x',
  TRUTHSOCIAL: 'truthsocial',
} as const;

export type SocialPlatform = (typeof SOCIAL_PLATFORM)[keyof typeof SOCIAL_PLATFORM];

export const SOCIAL_PLATFORMS = [SOCIAL_PLATFORM.X, SOCIAL_PLATFORM.TRUTHSOCIAL] as const satisfies readonly SocialPlatform[];

export function parseSocialPlatform(raw: string): SocialPlatform | null {
  const k = raw.trim().toLowerCase();
  if (k === SOCIAL_PLATFORM.X) return SOCIAL_PLATFORM.X;
  if (k === SOCIAL_PLATFORM.TRUTHSOCIAL) return SOCIAL_PLATFORM.TRUTHSOCIAL;
  return null;
}

export function socialProfileUrl(platform: SocialPlatform, screenName: string): string {
  const sn = screenName.replace(/^@/, '').trim();
  if (platform === SOCIAL_PLATFORM.TRUTHSOCIAL) {
    return `https://truthsocial.com/@${encodeURIComponent(sn)}`;
  }
  return `https://x.com/${encodeURIComponent(sn)}`;
}
