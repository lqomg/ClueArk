import {
  classifySocialFeedItem,
  isSocialItemSourceFeedEligible,
} from './feed-social-classification.util';

describe('feed social classification - truthsocial', () => {
  it('classifies truthsocial original post with media as normal', () => {
    const meta = classifySocialFeedItem({
      platform: 'truthsocial',
      postId: '115883475463948362',
      sourceScreenName: 'realDonaldTrump',
      title: 'I have been briefed on the record cold wave and will coordinate federal response.',
      summary: 'I have been briefed on the record cold wave and will coordinate federal response.',
      social: {
        postType: 'original',
        authorScreenName: 'realDonaldTrump',
        hasMedia: true,
        expandedUrls: [],
      },
    });

    expect(meta.platform).toBe('truthsocial');
    expect(meta.postType).toBe('original');
    expect(meta.quality).toBe('normal');
    expect(meta.semanticEligible).toBe(true);
    expect(isSocialItemSourceFeedEligible(meta, true)).toBe(true);
  });

  it('classifies truthsocial repost as repost_only', () => {
    const meta = classifySocialFeedItem({
      platform: 'truthsocial',
      postId: '115883475463948363',
      sourceScreenName: 'realDonaldTrump',
      title: 'RT @FoxNews: RECORD BREAKER: A documentary announcement',
      summary: 'RT @FoxNews: RECORD BREAKER: A documentary announcement',
      social: {
        postType: 'repost',
        authorScreenName: 'realDonaldTrump',
        referencedAuthorScreenName: 'FoxNews',
      },
    });

    expect(meta.postType).toBe('repost');
    expect(meta.quality).toBe('repost_only');
    expect(meta.semanticEligible).toBe(false);
    expect(isSocialItemSourceFeedEligible(meta, true)).toBe(false);
  });

  it('classifies truthsocial quote post as normal', () => {
    const meta = classifySocialFeedItem({
      platform: 'truthsocial',
      postId: '115883475463948364',
      sourceScreenName: 'realDonaldTrump',
      title: 'Great point! I agree with this completely.',
      summary: 'Great point! I agree with this completely.',
      social: {
        postType: 'quote',
        authorScreenName: 'realDonaldTrump',
        referencedAuthorScreenName: 'FoxNews',
      },
    });

    expect(meta.postType).toBe('quote');
    expect(meta.quality).toBe('normal');
    expect(meta.semanticEligible).toBe(true);
    expect(isSocialItemSourceFeedEligible(meta, true)).toBe(false);
    expect(meta.skipReason).toBe('social_quote_missing_text');
  });

  it('classifies truthsocial reply as normal', () => {
    const meta = classifySocialFeedItem({
      platform: 'truthsocial',
      postId: '115883475463948365',
      sourceScreenName: 'realDonaldTrump',
      title: 'Thank you for your support! We will Make America Great Again!',
      summary: 'Thank you for your support! We will Make America Great Again!',
      social: {
        postType: 'reply',
        authorScreenName: 'realDonaldTrump',
      },
    });

    expect(meta.postType).toBe('reply');
    expect(meta.quality).toBe('normal');
    expect(meta.semanticEligible).toBe(true);
  });

  it('classifies truthsocial link-only post as link_only', () => {
    const meta = classifySocialFeedItem({
      platform: 'truthsocial',
      postId: '115883475463948366',
      sourceScreenName: 'realDonaldTrump',
      title: 'https://example.com/article',
      summary: 'https://example.com/article',
      social: {
        postType: 'original',
        authorScreenName: 'realDonaldTrump',
        expandedUrls: ['https://example.com/article'],
      },
    });

    expect(meta.quality).toBe('link_only');
    expect(meta.semanticEligible).toBe(false);
  });

  it('classifies card-title posts as shared links instead of authored statements', () => {
    const meta = classifySocialFeedItem({
      platform: 'truthsocial',
      postId: '115883475463948369',
      sourceScreenName: 'officialAccount',
      title: 'Official says a policy proposal is under review: https://example.com/article',
      summary: 'Official says a policy proposal is under review: https://example.com/article',
      social: {
        postType: 'original',
        authorScreenName: 'officialAccount',
        authoredText: 'Official says a policy proposal is under review: https://example.com/article',
        expandedUrls: ['https://example.com/article'],
        linkPreviews: [
          {
            url: 'https://example.com/article',
            title: 'Official says a policy proposal is under review',
          },
        ],
      },
    });

    expect(meta.contentRole).toBe('shared_link');
    expect(meta.authoredText).toContain('Official says');
    expect(meta.linkPreviews).toEqual([
      expect.objectContaining({ title: 'Official says a policy proposal is under review' }),
    ]);
  });

  it('recognizes a preview title with a provider suffix as a shared link', () => {
    const meta = classifySocialFeedItem({
      platform: 'truthsocial',
      postId: '115883475463948371',
      sourceScreenName: 'officialAccount',
      title: 'Official considers new policy - Example News https://example.com/article',
      summary: '',
      social: {
        postType: 'original',
        authorScreenName: 'officialAccount',
        authoredText: 'Official considers new policy - Example News https://example.com/article',
        expandedUrls: ['https://example.com/article'],
        linkPreviews: [{ url: 'https://example.com/article', title: 'Official considers new policy' }],
      },
    });

    expect(meta.contentRole).toBe('shared_link');
    expect(isSocialItemSourceFeedEligible(meta, true)).toBe(true);
    expect(meta.semanticEligible).toBe(false);
  });

  it('keeps commentary attached to a link as authored_with_link', () => {
    const meta = classifySocialFeedItem({
      platform: 'truthsocial',
      postId: '115883475463948370',
      sourceScreenName: 'officialAccount',
      title: 'This report gets the facts wrong. Read it here: https://example.com/article',
      summary: 'This report gets the facts wrong. Read it here: https://example.com/article',
      social: {
        postType: 'original',
        authorScreenName: 'officialAccount',
        authoredText: 'This report gets the facts wrong. Read it here: https://example.com/article',
        expandedUrls: ['https://example.com/article'],
        linkPreviews: [
          { url: 'https://example.com/article', title: 'Analyst report on the policy proposal' },
        ],
      },
    });

    expect(meta.contentRole).toBe('authored_with_link');
  });

  it('classifies truthsocial too-short post as too_short', () => {
    const meta = classifySocialFeedItem({
      platform: 'truthsocial',
      postId: '115883475463948367',
      sourceScreenName: 'realDonaldTrump',
      title: 'Sad!',
      summary: 'Sad!',
      social: {
        postType: 'original',
        authorScreenName: 'realDonaldTrump',
      },
    });

    expect(meta.quality).toBe('too_short');
    expect(meta.semanticEligible).toBe(false);
    expect(isSocialItemSourceFeedEligible(meta, true)).toBe(false);
  });

  it('classifies truthsocial media-only post as media_only', () => {
    const meta = classifySocialFeedItem({
      platform: 'truthsocial',
      postId: '115883475463948368',
      sourceScreenName: 'realDonaldTrump',
      title: '',
      summary: '',
      social: {
        postType: 'original',
        authorScreenName: 'realDonaldTrump',
        hasMedia: true,
      },
    });

    expect(meta.quality).toBe('media_only');
    expect(meta.semanticEligible).toBe(false);
  });
});
