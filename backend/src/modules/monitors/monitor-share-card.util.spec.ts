import {
  buildShareCardHtml,
  developmentOpenPath,
  developmentSharePath,
  escapeHtml,
  normalizeShareUiLocale,
  topicOpenPath,
  topicSharePath,
  truncateShareDescription,
} from './monitor-share-card.util';

describe('monitor-share-card.util', () => {
  it('builds share and open paths', () => {
    const id = '507f1f77bcf86cd799439011';
    const devId = '507f1f77bcf86cd799439012';
    expect(topicSharePath(id)).toBe('/s/t/507f1f77bcf86cd799439011');
    expect(topicOpenPath(id)).toBe('/app/topics/507f1f77bcf86cd799439011');
    expect(developmentSharePath(devId)).toBe('/s/d/507f1f77bcf86cd799439012');
    expect(developmentOpenPath(id, devId)).toBe(
      '/app/topics/507f1f77bcf86cd799439011/developments/507f1f77bcf86cd799439012',
    );
  });

  it('normalizes share ui locale', () => {
    expect(normalizeShareUiLocale('zh-CN')).toBe('zh-CN');
    expect(normalizeShareUiLocale('en-US')).toBe('en');
    expect(normalizeShareUiLocale('ja')).toBe('ja');
    expect(normalizeShareUiLocale(undefined)).toBe('en');
  });

  it('escapes html', () => {
    expect(escapeHtml(`a<"&'>`)).toBe('a&lt;&quot;&amp;&#39;&gt;');
  });

  it('truncates description', () => {
    expect(truncateShareDescription('short')).toBe('short');
    expect(truncateShareDescription('x'.repeat(200)).endsWith('…')).toBe(true);
  });

  it('embeds compact topic landing without source chips', () => {
    const html = buildShareCardHtml({
      webBaseUrl: 'https://clueark.com',
      lang: 'zh-CN',
      meta: {
        kind: 'topic',
        id: '507f1f77bcf86cd799439011',
        title: 'Trump <quotes>',
        description: 'desc & more',
        bodyDescription: 'longer body',
        coverImageUrl: 'https://cdn.example/cover.png',
        isOfficial: true,
        sharePath: '/s/t/507f1f77bcf86cd799439011',
        openPath: '/app/topics/507f1f77bcf86cd799439011',
        sourceCount: 4,
        developmentCount: 12,
        recentDevelopments: [
          { id: 'd1', title: 'Dev <one>', summary: 'sum & a' },
        ],
      },
    });
    expect(html).toContain('持续关注中');
    expect(html).toContain('12 条进展 · 4 个信源');
    expect(html).toContain('要事不偏，进展可跟，提醒即达');
    expect(html).toContain('跟进关注最新消息');
    expect(html).toContain('foot-row');
    expect(html).not.toContain('source-list');
    expect(html).not.toContain('<header class="top">');
  });

  it('localizes chrome for english with compact footer', () => {
    const html = buildShareCardHtml({
      webBaseUrl: 'https://clueark.com',
      lang: 'en',
      meta: {
        kind: 'development',
        id: '507f1f77bcf86cd799439012',
        title: 'Crossing open',
        summary: 'short og',
        bodySummary: 'full summary text',
        whyItMatters: 'matters because X',
        monitorId: '507f1f77bcf86cd799439011',
        monitorTitle: 'Hormuz',
        coverImageUrl: null,
        isOfficial: false,
        sharePath: '/s/d/507f1f77bcf86cd799439012',
        openPath:
          '/app/topics/507f1f77bcf86cd799439011/developments/507f1f77bcf86cd799439012',
        sourceCount: 2,
        evidenceTitles: ['Evidence A'],
      },
    });
    expect(html).toContain('lang="en"');
    expect(html).toContain('Actively monitoring');
    expect(html).toContain('2 sources');
    expect(html).toContain('Open in ClueArk');
    expect(html).toContain('Follow the latest updates');
    expect(html).not.toContain('source-list');
  });
});
