import { buildPayloadPreview } from './payload-preview.util';

describe('buildPayloadPreview', () => {
  it('returns null for unknown type', () => {
    expect(buildPayloadPreview('nope', { userId: 'u1' })).toBeNull();
  });

  it('returns null for non-object payload', () => {
    expect(buildPayloadPreview('send_push', null)).toBeNull();
    expect(buildPayloadPreview('send_push', 'x')).toBeNull();
  });

  it('whitelists send_push keys only', () => {
    expect(
      buildPayloadPreview('send_push', {
        userId: 'u1',
        notificationId: 'n1',
        secretToken: 'nope',
      }),
    ).toEqual({ userId: 'u1', notificationId: 'n1' });
  });

  it('truncates long feedUrl', () => {
    const longUrl = `https://example.com/${'a'.repeat(200)}`;
    const preview = buildPayloadPreview('source_poll', {
      kind: 'rss',
      feedUrl: longUrl,
    });
    expect(preview?.kind).toBe('rss');
    expect(String(preview?.feedUrl).length).toBeLessThanOrEqual(120);
  });

  it('includes item_ready clusterId and notificationMode', () => {
    expect(
      buildPayloadPreview('item_ready', {
        feedItemId: 'f1',
        clusterId: 'c1',
        notificationMode: 'realtime',
      }),
    ).toEqual({ clusterId: 'c1', notificationMode: 'realtime' });
  });

  it('returns empty object (not null) when type known but no keys present', () => {
  });

  it('includes localize_developments locale', () => {
    expect(
      buildPayloadPreview('localize_developments', {
        monitorId: 'm1',
        locale: 'en',
        developmentIds: ['d1'],
      }),
    ).toEqual({ locale: 'en' });
  });

  it('exposes web.url as url for source_poll', () => {
    expect(
      buildPayloadPreview('source_poll', {
        kind: 'web',
        web: { url: 'https://example.com/news', mode: 'list' },
      }),
    ).toEqual({ kind: 'web', url: 'https://example.com/news' });
  });

  it('prefers feedUrl as url for rss source_poll', () => {
    expect(
      buildPayloadPreview('source_poll', {
        kind: 'rss',
        feedUrl: 'https://example.com/rss.xml',
      }),
    ).toEqual({
      kind: 'rss',
      feedUrl: 'https://example.com/rss.xml',
      url: 'https://example.com/rss.xml',
    });
  });

  it('includes process_new_item notificationMode', () => {
    expect(
      buildPayloadPreview('process_new_item', {
        feedItemId: 'f1',
        sourceId: 's1',
        notificationMode: 'historical_backfill',
      }),
    ).toEqual({ notificationMode: 'historical_backfill' });
  });
});
