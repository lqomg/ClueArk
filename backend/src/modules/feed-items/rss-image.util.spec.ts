import { pickFirstHttpImage, pickRssImageUrl } from './rss-image.util';

describe('pickRssImageUrl', () => {
  it('prefers enclosure image', () => {
    expect(
      pickRssImageUrl({
        enclosure: { url: 'https://cdn.example.com/a.jpg', type: 'image/jpeg' },
        content: '<img src="https://cdn.example.com/b.png" />',
      }),
    ).toBe('https://cdn.example.com/a.jpg');
  });

  it('falls back to content:encoded img src', () => {
    expect(
      pickRssImageUrl({
        link: 'https://news.example.com/story/1',
        'content:encoded':
          '<p>hi</p><img src="https://media.example.com/uploads/hero.webp" alt="x" />',
      }),
    ).toBe('https://media.example.com/uploads/hero.webp');
  });

  it('resolves relative img against item link', () => {
    expect(
      pickRssImageUrl({
        link: 'https://news.example.com/story/1',
        description: '<img src="/images/cover.png" />',
      }),
    ).toBe('https://news.example.com/images/cover.png');
  });

  it('reads first srcset candidate', () => {
    expect(
      pickRssImageUrl({
        link: 'https://news.example.com/story/1',
        content:
          '<img srcset="/img/a.jpg 1x, /img/a@2x.jpg 2x" src="/img/fallback.gif" />',
      }),
    ).toMatch(/\/img\//);
  });

  it('ignores data URIs', () => {
    expect(
      pickRssImageUrl({
        link: 'https://news.example.com/story/1',
        content: '<img src="data:image/png;base64,aaaa" /><p>nope</p>',
      }),
    ).toBe('');
  });
});

describe('pickFirstHttpImage', () => {
  it('returns first http(s) url', () => {
    expect(pickFirstHttpImage(['not-a-url', 'https://x.test/a.jpg'])).toBe('https://x.test/a.jpg');
  });
});
