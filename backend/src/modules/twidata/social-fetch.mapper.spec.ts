import {
  mapTruthPostsToIngestItems,
  mapXTweetsToIngestItems,
  maxPostId,
} from './social-fetch.mapper';
import { isTruthTrumpScreenName } from './truth-trump.constants';

describe('social-fetch.mapper', () => {
  it('maps X original tweet with media', () => {
    const items = mapXTweetsToIngestItems(
      [
        {
          id_str: '123',
          full_text: 'hello world from twidata',
          tweet_created_at: '2024-01-01T00:00:00.000Z',
          user: { screen_name: 'elonmusk' },
          entities: { media: [{ media_url_https: 'https://pbs.twimg.com/a.jpg' }] },
        },
      ],
      'elonmusk',
    );
    expect(items).toHaveLength(1);
    expect(items[0].guid).toBe('123');
    expect(items[0].social?.postType).toBe('original');
    expect(items[0].mediaUrls?.[0]).toContain('pbs.twimg.com');
  });

  it('maps X retweet as repost', () => {
    const items = mapXTweetsToIngestItems(
      [
        {
          id_str: '9',
          full_text: 'RT @other: hi',
          retweeted_status: {
            id_str: '8',
            full_text: 'hi',
            user: { screen_name: 'other' },
          },
        },
      ],
      'elonmusk',
    );
    expect(items[0].social?.postType).toBe('repost');
    expect(items[0].social?.referencedAuthorScreenName).toBe('other');
  });

  it('skips removed Truth posts and maps originalId', () => {
    const items = mapTruthPostsToIngestItems([
      {
        originalId: '117',
        originalUrl: 'https://truthsocial.com/@realDonaldTrump/117',
        publishedAt: '2026-11-26T21:29:15.000Z',
        postType: 'original',
        text: 'View image',
        media: [{ url: 'https://cdn.example/a.jpg', medium: 'image' }],
        removed: false,
      },
      {
        originalId: '116',
        text: 'gone',
        removed: true,
      },
    ]);
    expect(items).toHaveLength(1);
    expect(items[0].guid).toBe('117');
    expect(items[0].social?.platform).toBe('truthsocial');
    expect(items[0].mediaUrls).toEqual(['https://cdn.example/a.jpg']);
  });

  it('maxPostId picks greater snowflake', () => {
    expect(maxPostId(['10', '2', '100'])).toBe('100');
  });
});

describe('truth-trump.constants', () => {
  it('accepts only realDonaldTrump', () => {
    expect(isTruthTrumpScreenName('realDonaldTrump')).toBe(true);
    expect(isTruthTrumpScreenName('@realDonaldTrump')).toBe(true);
    expect(isTruthTrumpScreenName('SomeoneElse')).toBe(false);
  });
});
