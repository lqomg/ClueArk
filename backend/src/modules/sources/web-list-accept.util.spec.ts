import {
  compactHtmlForWebListLlm,
  normalizeWebListSelectors,
  scoreWebListExtraction,
} from './web-list-accept.util';

describe('web-list-accept.util', () => {
  it('compacts html by stripping scripts and truncating', () => {
    const html = `<html><script>evil()</script><style>.x{}</style><body>${'a'.repeat(100)}</body></html>`;
    const out = compactHtmlForWebListLlm(html, 80);
    expect(out).not.toContain('evil');
    expect(out).not.toContain('.x{}');
    expect(out.length).toBeLessThanOrEqual(100);
  });

  it('normalizes selector fields', () => {
    expect(
      normalizeWebListSelectors({
        listItemSelector: '  ul.news-list > li ',
        linkSelector: undefined,
        notes: 'x'.repeat(600),
      }),
    ).toEqual({
      listItemSelector: 'ul.news-list > li',
      linkSelector: '',
      titleSelector: '',
      publishedAtSelector: '',
      notes: 'x'.repeat(500),
    });
  });

  it('scores extraction with min good items', () => {
    const items = Array.from({ length: 5 }, (_, i) => ({
      title: `官方通知标题足够长 ${i}`,
      link: `https://example.com/n/${i}`,
      summary: '',
      publishedAt: new Date('2026-10-01T00:00:00Z'),
    }));
    expect(scoreWebListExtraction(items).ok).toBe(true);
    expect(scoreWebListExtraction(items.slice(0, 2)).error).toBe('html_list_too_few_items');
  });

  it('rejects when good items lack publishedAt', () => {
    const items = Array.from({ length: 5 }, (_, i) => ({
      title: `官方通知标题足够长 ${i}`,
      link: `https://example.com/n/${i}`,
      summary: '',
      publishedAt: null as Date | null,
    }));
    expect(scoreWebListExtraction(items).error).toBe('html_list_missing_dates');
  });

  it('rejects when good items lack http links', () => {
    const items = Array.from({ length: 5 }, (_, i) => ({
      title: `官方通知标题足够长 ${i}`,
      link: '',
      summary: '',
      publishedAt: new Date('2026-10-01T00:00:00Z'),
    }));
    expect(scoreWebListExtraction(items).error).toBe('html_list_too_few_items');
  });

  it('rejects when too few dated good items even if titles look fine', () => {
    const items = Array.from({ length: 5 }, (_, i) => ({
      title: `官方通知标题足够长 ${i}`,
      link: `https://example.com/n/${i}`,
      summary: '',
      publishedAt: i < 2 ? new Date('2026-10-01T00:00:00Z') : null,
    }));
    expect(scoreWebListExtraction(items).error).toBe('html_list_missing_dates');
  });

  it('marks stale when median date is too old', () => {
    const items = Array.from({ length: 5 }, (_, i) => ({
      title: `很久以前的通知标题 ${i}`,
      link: `https://example.com/old/${i}`,
      summary: '',
      publishedAt: new Date('2015-01-01T00:00:00Z'),
    }));
    expect(scoreWebListExtraction(items, { maxAgeYears: 3 }).error).toBe('html_list_stale');
  });

  it('rejects future-heavy dates (deadline/effective columns mistaken as publishedAt)', () => {
    const now = new Date('2026-11-20T12:00:00.000Z');
    const items = Array.from({ length: 5 }, (_, i) => ({
      title: `政策合规条目标题足够长 ${i}`,
      link: `https://example.com/policy/${i}`,
      summary: '',
      publishedAt: new Date('2027-01-27T00:00:00.000Z'),
    }));
    expect(scoreWebListExtraction(items, { now }).error).toBe(
      'html_list_future_or_deadline_dates',
    );
  });

  it('does not count future dates toward the dated quota', () => {
    const now = new Date('2026-11-20T12:00:00.000Z');
    const items = Array.from({ length: 5 }, (_, i) => ({
      title: `混合日期通知标题足够长 ${i}`,
      link: `https://example.com/n/${i}`,
      summary: '',
      // Only 2 past dates, rest future → still below minGood valid publishedAt count
      publishedAt:
        i < 2 ? new Date('2026-10-01T00:00:00.000Z') : new Date('2027-06-01T00:00:00.000Z'),
    }));
    const scored = scoreWebListExtraction(items, { now });
    expect(scored.withTime).toBe(2);
    expect(scored.error).toBe('html_list_future_or_deadline_dates');
  });
});
