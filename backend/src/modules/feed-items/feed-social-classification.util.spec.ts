import {
  classifySocialFeedItem,
  isSocialItemSourceFeedEligible,
  resolveAuthorDevelopmentSkipReason,
} from './feed-social-classification.util';

describe('feed social classification', () => {
  it('marks normal original posts as eligible', () => {
    const meta = classifySocialFeedItem({
      platform: 'x',
      postId: '1',
      sourceScreenName: 'realdonaldtrump',
      title: 'I have been briefed on the record cold wave and will coordinate federal response.',
      summary: 'I have been briefed on the record cold wave and will coordinate federal response.',
      social: { postType: 'original', authorScreenName: 'realdonaldtrump' },
    });

    expect(meta.quality).toBe('normal');
    expect(meta.semanticEligible).toBe(true);
    expect(isSocialItemSourceFeedEligible(meta, true)).toBe(true);
    expect(meta.contentRole).toBe('authored_text');
  });

  it('keeps URL-only posts for storage but excludes semantic work', () => {
    const meta = classifySocialFeedItem({
      platform: 'x',
      postId: '2',
      sourceScreenName: 'realdonaldtrump',
      title: 'https://t.co/LU644jFVH2',
      summary: 'https://t.co/LU644jFVH2',
      social: { postType: 'original', expandedUrls: ['https://example.com/card'] },
    });

    expect(meta.quality).toBe('link_only');
    expect(meta.semanticEligible).toBe(false);
    expect(meta.contentRole).toBe('shared_link');
    expect(isSocialItemSourceFeedEligible(meta, true)).toBe(true);
    expect(isSocialItemSourceFeedEligible(meta, false)).toBe(true);
  });

  it('filters repost-only items from source-feed filtered mode', () => {
    const meta = classifySocialFeedItem({
      platform: 'x',
      postId: '3',
      sourceScreenName: 'realdonaldtrump',
      title: 'RT @FoxNews: RECORD BREAKER: A documentary announcement',
      summary: 'RT @FoxNews: RECORD BREAKER: A documentary announcement',
      social: { postType: 'repost', referencedAuthorScreenName: 'FoxNews' },
    });

    expect(meta.postType).toBe('repost');
    expect(meta.quality).toBe('repost_only');
    expect(isSocialItemSourceFeedEligible(meta, true)).toBe(false);
  });

  it('filters too-short original posts from source-feed filtered mode', () => {
    const meta = classifySocialFeedItem({
      platform: 'x',
      postId: '4',
      sourceScreenName: 'elonmusk',
      title: 'Yes',
      summary: 'Yes',
      social: { postType: 'original', authorScreenName: 'elonmusk', authoredText: 'Yes' },
    });

    expect(meta.quality).toBe('too_short');
    expect(isSocialItemSourceFeedEligible(meta, true)).toBe(false);
    expect(meta.skipReason).toBe('social_too_short');
  });

  it('filters quote tweets that lack quoted text', () => {
    const meta = classifySocialFeedItem({
      platform: 'x',
      postId: '5',
      sourceScreenName: 'elonmusk',
      title: 'Yes',
      summary: 'Yes',
      social: {
        postType: 'quote',
        authorScreenName: 'elonmusk',
        authoredText: 'Yes',
        referencedAuthorScreenName: 'yunta_tsai',
      },
    });

    expect(meta.postType).toBe('quote');
    expect(isSocialItemSourceFeedEligible(meta, true)).toBe(false);
    expect(meta.skipReason).toBe('social_quote_missing_text');
  });

  it('keeps short quote tweets eligible when quoted text is present', () => {
    const meta = classifySocialFeedItem({
      platform: 'x',
      postId: '6',
      sourceScreenName: 'elonmusk',
      title: 'Yes',
      summary: 'Yes',
      social: {
        postType: 'quote',
        authorScreenName: 'elonmusk',
        authoredText: 'Yes',
        quotedText: 'OpenAI launched GPT-5 today with live web browsing.',
        referencedAuthorScreenName: 'openai',
      },
    });

    expect(meta.quality).toBe('too_short');
    expect(meta.quotedText).toContain('GPT-5');
    expect(isSocialItemSourceFeedEligible(meta, true)).toBe(true);
  });
});

describe('resolveAuthorDevelopmentSkipReason', () => {
  it('skips short authored text even if quality is not too_short', () => {
    expect(
      resolveAuthorDevelopmentSkipReason({
        postType: 'original',
        quality: 'normal',
        authoredText: 'Yep. Yep.',
      }),
    ).toBe('social_too_short');
  });

  it('does not skip short authored text when quoted text is present', () => {
    expect(
      resolveAuthorDevelopmentSkipReason({
        postType: 'quote',
        quality: 'too_short',
        authoredText: 'Yes',
        quotedText: 'OpenAI launched GPT-5 today with live web browsing.',
      }),
    ).toBeNull();
  });

  it('does not skip longer original posts', () => {
    expect(
      resolveAuthorDevelopmentSkipReason({
        postType: 'original',
        quality: 'normal',
        authoredText:
          'Europe is a museum of bureaucracy, and the memes write themselves.',
      }),
    ).toBeNull();
  });
});
