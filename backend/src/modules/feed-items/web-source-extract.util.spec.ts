import { extractWebSourceItems, parseFlexibleDateText } from './web-source-extract.util';
import { readFileSync } from 'fs';
import { join } from 'path';

describe('extractWebSourceItems', () => {
  it('extracts unique linked items from a list page using selectors', () => {
    const html = `
      <html>
        <body>
          <article class="news-item">
            <a class="title" href="/news/a?utm_source=x">Alpha breakthrough</a>
            <time datetime="2026-06-30T08:15:00Z">ignored</time>
            <p class="summary">A compact summary about the first item.</p>
          </article>
          <article class="news-item">
            <a class="title" href="https://example.com/news/a">Alpha duplicate</a>
            <time datetime="2026-06-30T09:00:00Z">ignored</time>
            <p class="summary">Duplicate should be removed by normalized URL.</p>
          </article>
          <article class="news-item">
            <a class="title" href="/news/b">Beta market analysis</a>
            <p class="summary">A compact summary about the second item.</p>
          </article>
        </body>
      </html>
    `;

    const items = extractWebSourceItems({
      html,
      baseUrl: 'https://example.com/list',
      mode: 'list',
      listItemSelector: 'article.news-item',
      linkSelector: 'a.title',
      titleSelector: 'a.title',
      summarySelector: 'p.summary',
      publishedAtSelector: 'time',
    });

    expect(items).toEqual([
      {
        link: 'https://example.com/news/a?utm_source=x',
        title: 'Alpha breakthrough',
        summary: 'A compact summary about the first item.',
        publishedAt: new Date('2026-06-30T08:15:00Z'),
      },
      {
        link: 'https://example.com/news/b',
        title: 'Beta market analysis',
        summary: 'A compact summary about the second item.',
        publishedAt: null,
      },
    ]);
  });

  it('extracts a single page as one item when mode is single_page', () => {
    const html = `
      <html>
        <head><title>Official update</title></head>
        <body>
          <main>
            <h1>Official update</h1>
            <time datetime="2026-06-29">June 29</time>
            <p>First useful paragraph.</p>
            <p>Second useful paragraph.</p>
          </main>
        </body>
      </html>
    `;

    const items = extractWebSourceItems({
      html,
      baseUrl: 'https://gov.example.com/notice',
      mode: 'single_page',
      titleSelector: 'h1',
      summarySelector: 'main',
      publishedAtSelector: 'time',
    });

    expect(items).toEqual([
      {
        link: 'https://gov.example.com/notice',
        title: 'Official update',
        summary: 'Official update June 29 First useful paragraph. Second useful paragraph.',
        publishedAt: new Date('2026-06-29T00:00:00.000Z'),
      },
    ]);
  });

  it('parses glued day+year.month date text', () => {
    expect(parseFlexibleDateText('302026.10')?.toISOString().slice(0, 10)).toBe('2026-10-30');
    expect(parseFlexibleDateText('2026-10-29')?.toISOString().slice(0, 10)).toBe('2026-10-29');
  });

  it('parses English month-day-year embedded in titles', () => {
    expect(
      parseFlexibleDateText('Policy announcement: November 18, 2021')?.toISOString().slice(0, 10),
    ).toBe('2021-11-18');
    expect(
      parseFlexibleDateText('Helpful tips for white label developers: February 10, 2025')
        ?.toISOString()
        .slice(0, 10),
    ).toBe('2025-02-10');
  });

  it('falls back to title-embedded date when list item has no time node', () => {
    const html = `
      <ul>
        <li class="announcement__post">
          <h2 class="announcement__post-title">Policy announcement: July 27, 2022</h2>
          <a class="announcement__post-body-read-more-link" href="/post/2022-07-27">Read more</a>
        </li>
      </ul>
    `;
    const items = extractWebSourceItems({
      html,
      baseUrl: 'https://support.google.com/googleplay/android-developer/announcements/',
      mode: 'list',
      listItemSelector: 'li.announcement__post',
      linkSelector: 'a.announcement__post-body-read-more-link',
      titleSelector: 'h2.announcement__post-title',
      publishedAtSelector: '',
    });
    expect(items).toHaveLength(1);
    expect(items[0]?.publishedAt?.toISOString().slice(0, 10)).toBe('2022-07-27');
  });

  it('skips list items whose title is a raw URL', () => {
    const html = `
      <ul class="news-list">
        <li><a class="title" href="https://example.com/a">https://example.com/a</a><span class="time">2026-10-01</span></li>
        <li><a class="title" href="https://example.com/b">真正的公告标题要够长</a><span class="time">2026-10-02</span></li>
      </ul>
    `;
    const items = extractWebSourceItems({
      html,
      baseUrl: 'https://example.com/',
      mode: 'list',
      listItemSelector: 'ul.news-list > li',
      linkSelector: 'a.title',
      titleSelector: 'a.title',
      publishedAtSelector: 'span.time',
    });
    expect(items).toHaveLength(1);
    expect(items[0]?.title).toBe('真正的公告标题要够长');
  });

  it('extracts from chsi-like fixture with selectors', () => {
    const html = readFileSync(
      join(__dirname, '../../../test/fixtures/web-list/chsi-kydt-mini.html'),
      'utf8',
    );
    const items = extractWebSourceItems({
      html,
      baseUrl: 'https://yz.chsi.com.cn/kyzx/kydt/',
      mode: 'list',
      listItemSelector: 'ul.news-list > li',
      linkSelector: '.title a',
      titleSelector: '.title a',
      publishedAtSelector: '.time',
    });
    expect(items.length).toBeGreaterThanOrEqual(5);
    expect(items[0]?.title).not.toMatch(/^https?:\/\//);
    expect(items[0]?.publishedAt).toBeInstanceOf(Date);
  });

  it('extracts URLs from a sitemap', () => {
    const xml = `
      <urlset>
        <url>
          <loc>https://example.com/a</loc>
          <lastmod>2026-06-28T12:00:00Z</lastmod>
        </url>
        <url>
          <loc>https://example.com/b</loc>
        </url>
      </urlset>
    `;

    const items = extractWebSourceItems({
      html: xml,
      baseUrl: 'https://example.com/sitemap.xml',
      mode: 'sitemap',
    });

    expect(items).toEqual([
      {
        link: 'https://example.com/a',
        title: 'https://example.com/a',
        summary: 'https://example.com/a',
        publishedAt: new Date('2026-06-28T12:00:00Z'),
      },
      {
        link: 'https://example.com/b',
        title: 'https://example.com/b',
        summary: 'https://example.com/b',
        publishedAt: null,
      },
    ]);
  });
});
