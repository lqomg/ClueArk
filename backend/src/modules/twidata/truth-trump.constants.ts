/** Truth Social 产品约束：仅特朗普官方账号 */
export const TRUTH_TRUMP_SCREEN_NAME = 'realDonaldTrump';

/**
 * Truth Social Mastodon 数字账号 ID（公开资料）。
 * Twidata `/truth/trump/*` 不依赖此 ID；Source 指纹与水位仍需要稳定 userId。
 */
export const TRUTH_TRUMP_USER_ID = '107780';

export const TRUTH_TRUMP_PROFILE_URL = `https://truthsocial.com/@${TRUTH_TRUMP_SCREEN_NAME}`;

export function normalizeTruthScreenName(raw: string): string {
  return raw.replace(/^@/, '').trim();
}

export function isTruthTrumpScreenName(raw: string): boolean {
  return normalizeTruthScreenName(raw).toLowerCase() === TRUTH_TRUMP_SCREEN_NAME.toLowerCase();
}
