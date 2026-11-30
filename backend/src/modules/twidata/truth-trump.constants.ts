/** Truth Social product constraint: Trump official account only */
export const TRUTH_TRUMP_SCREEN_NAME = 'realDonaldTrump';

/**
 * Truth Social Mastodon numeric account id (public reference).
 * Twidata `/truth/trump/*` does not require it; source fingerprints still need stable userId.
 */
export const TRUTH_TRUMP_USER_ID = '107780';

export const TRUTH_TRUMP_PROFILE_URL = `https://truthsocial.com/@${TRUTH_TRUMP_SCREEN_NAME}`;

export function normalizeTruthScreenName(raw: string): string {
  return raw.replace(/^@/, '').trim();
}

export function isTruthTrumpScreenName(raw: string): boolean {
  return normalizeTruthScreenName(raw).toLowerCase() === TRUTH_TRUMP_SCREEN_NAME.toLowerCase();
}
