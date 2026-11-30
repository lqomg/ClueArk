import {
  discoverRssFeedUrlsFromHtml,
  isBareHostUrl,
  isJunkSuggestTargetUrl,
  looksLikeSitemapUrl,
  parseXScreenNameFromUrlOrHandle,
} from './source-rss-discover.util';

describe('source-rss-discover.util', () => {
  it('discovers alternate rss links', () => {
    const html = `
      <html><head>
        <link rel="alternate" type="application/rss+xml" href="/blog/rss.xml" />
      </head></html>`;
    expect(discoverRssFeedUrlsFromHtml(html, 'https://example.com/posts')).toEqual([
      'https://example.com/blog/rss.xml',
    ]);
  });

  it('does not invent /feed paths when alternate is missing', () => {
    const html = `<html><head><title>no feed</title></head></html>`;
    expect(discoverRssFeedUrlsFromHtml(html, 'https://www.example.gov.cn/news')).toEqual([]);
  });

  it('flags junk and bare-host suggest targets', () => {
    expect(isJunkSuggestTargetUrl('https://error.taobao.com/tbpc/error.html')).toBe(true);
    expect(isJunkSuggestTargetUrl('https://www.eol.cn/e_html/sitemap/404.shtml')).toBe(true);
    expect(isJunkSuggestTargetUrl('https://www.example.com/news')).toBe(false);
    expect(isBareHostUrl('https://www.csrc.gov.cn/')).toBe(true);
    expect(isBareHostUrl('https://www.csrc.gov.cn/csrc/c100027/common_list.shtml')).toBe(false);
  });

  it('parses x handles and profile urls', () => {
    expect(parseXScreenNameFromUrlOrHandle('@OpenAI')).toBe('OpenAI');
    expect(parseXScreenNameFromUrlOrHandle('https://x.com/OpenAI')).toBe('OpenAI');
    expect(parseXScreenNameFromUrlOrHandle('https://example.com/x')).toBeNull();
  });

  it('detects sitemap urls', () => {
    expect(looksLikeSitemapUrl('https://example.com/sitemap.xml')).toBe(true);
    expect(looksLikeSitemapUrl('https://example.com/news')).toBe(false);
  });
});
