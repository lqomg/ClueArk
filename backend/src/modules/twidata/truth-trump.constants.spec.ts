import {
  isTruthTrumpScreenName,
  normalizeTruthScreenName,
  TRUTH_TRUMP_SCREEN_NAME,
  TRUTH_TRUMP_USER_ID,
} from './truth-trump.constants';

describe('truth-trump product constraint', () => {
  it('normalizes and accepts only Trump handle', () => {
    expect(normalizeTruthScreenName('@realDonaldTrump')).toBe(TRUTH_TRUMP_SCREEN_NAME);
    expect(isTruthTrumpScreenName('realDonaldTrump')).toBe(true);
    expect(isTruthTrumpScreenName('jdVance')).toBe(false);
    expect(TRUTH_TRUMP_USER_ID).toMatch(/^\d+$/);
  });
});
