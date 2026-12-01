import { mapTweetApiTweetsToIngestItems } from './social-fetch.mapper';

describe('tweetapi social-fetch.mapper', () => {
  it('maps original tweet with media', () => {
    const items = mapTweetApiTweetsToIngestItems(
      [
        {
          id: '123',
          text: 'hello from tweetapi',
          createdAt: '2024-01-01T00:00:00.000Z',
          type: 'tweet',
          author: { username: 'nasa' },
          media: [{ url: 'https://pbs.twimg.com/a.jpg' }],
        },
      ],
      'nasa',
    );
    expect(items).toHaveLength(1);
    expect(items[0].guid).toBe('123');
    expect(items[0].social?.postType).toBe('original');
    expect(items[0].mediaUrls?.[0]).toContain('pbs.twimg.com');
  });

  it('maps retweet as repost', () => {
    const items = mapTweetApiTweetsToIngestItems(
      [
        {
          id: '9',
          text: 'RT @other: hi',
          type: 'retweet',
          retweetedTweet: {
            id: '8',
            text: 'hi',
            author: { username: 'other' },
          },
        },
      ],
      'nasa',
    );
    expect(items[0].social?.postType).toBe('repost');
    expect(items[0].social?.referencedAuthorScreenName).toBe('other');
  });

  it('maps quote tweets', () => {
    const items = mapTweetApiTweetsToIngestItems(
      [
        {
          id: '11',
          text: 'adding context',
          type: 'quote',
          quotedTweet: {
            id: '10',
            text: 'original',
            author: { username: 'someone' },
          },
        },
      ],
      'nasa',
    );
    expect(items[0].social?.postType).toBe('quote');
    expect(items[0].social?.quotedText).toBe('original');
    expect(items[0].social?.referencedAuthorScreenName).toBe('someone');
  });
});
