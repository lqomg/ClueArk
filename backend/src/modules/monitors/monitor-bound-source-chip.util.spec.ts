import { boundSourceChipOpenUrl, boundSourceChipsFromDocs } from './monitor-bound-source-chip.util';

describe('boundSourceChipsFromDocs', () => {
  it('keeps monitor source order and prefers the RSS site url', () => {
    const chips = boundSourceChipsFromDocs(['b', 'a', 'missing'], [
      {
        _id: 'a',
        displayName: '市政府',
        kind: 'rss',
        config: { siteUrl: 'https://chengdu.gov.cn', feedUrl: 'https://chengdu.gov.cn/rss.xml' },
      },
      {
        _id: 'b',
        displayName: '经信局',
        kind: 'web',
        config: { url: 'https://jxj.chengdu.gov.cn' },
      },
    ]);
    expect(chips.map((chip) => chip.id)).toEqual(['b', 'a']);
    expect(chips[1]?.openUrl).toBe('https://chengdu.gov.cn/');
    expect(chips[0]?.avatarUrl).toBeNull();
    expect(chips[0]?.description).toBe('');
  });

  it('resolves avatar keys to public urls', () => {
    const chips = boundSourceChipsFromDocs(
      ['a'],
      [
        {
          _id: 'a',
          displayName: 'OpenAI',
          kind: 'web',
          avatarKey: 'avatars/openai.png',
          config: { url: 'https://openai.com' },
        },
      ],
      (key) => (key ? `https://cdn.example/${key}` : null),
    );
    expect(chips[0]?.avatarUrl).toBe('https://cdn.example/avatars/openai.png');
  });

  it('prefers sourceProfile.summary then social bio then note', () => {
    const chips = boundSourceChipsFromDocs(
      ['a', 'b', 'c'],
      [
        {
          _id: 'a',
          displayName: 'A',
          kind: 'web',
          note: '备注',
          sourceProfile: { summary: '画像摘要' },
          config: { url: 'https://a.example' },
        },
        {
          _id: 'b',
          displayName: 'B',
          kind: 'social',
          note: '备注',
          config: {
            platform: 'x',
            screenName: 'b',
            userId: '1',
            bio: '平台简介',
            profileUrl: 'https://x.com/b',
          },
        },
        {
          _id: 'c',
          displayName: 'C',
          kind: 'rss',
          note: '仅备注',
          config: { feedUrl: 'https://c.example/rss.xml' },
        },
      ],
    );
    expect(chips.map((c) => c.description)).toEqual(['画像摘要', '平台简介', '仅备注']);
  });

  it('drops non-http links', () => {
    expect(
      boundSourceChipOpenUrl({
        kind: 'web',
        config: { url: 'javascript:alert(1)' },
      }),
    ).toBe('');
  });
});
