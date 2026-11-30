import { SOURCE_KIND } from './source-kind';
import {
  assertSocialImportMatchesExisting,
  fingerprintFromRow,
  importRowFingerprintCandidates,
  importRowToCreateDto,
  importRowToUpdateDto,
  parseSocialImportFields,
  sourceRowToImportExport,
} from './sources-json-io.util';

describe('sources-json-io social import/export', () => {
  const socialConfig = {
    platform: 'x',
    userId: '4398626122',
    screenName: 'OpenAI',
    profileUrl: 'https://x.com/OpenAI',
    bio: 'OpenAI',
  };

  const socialRow = {
    kind: 'social',
    displayName: 'OpenAI',
    note: '官方账号',
    enabled: false,
    config: socialConfig,
    sourceProfile: {
      summary: 'OpenAI 官方 X',
      geoMarkets: ['us', 'global'],
      verticals: ['ai-ml'],
      industries: ['ai'],
      languages: ['en'],
      contentTypes: ['news'],
      sourceRole: 'company',
      confidence: 'manual',
    },
  };

  it('parses complete social import fields', () => {
    const parsed = parseSocialImportFields(socialConfig);
    expect(parsed.platform).toBe('x');
    expect(parsed.userId).toBe('4398626122');
    expect(parsed.screenName).toBe('OpenAI');
    expect(parsed.profileUrl).toBe('https://x.com/OpenAI');
  });

  it('rejects social import without numeric userId', () => {
    expect(() =>
      parseSocialImportFields({
        platform: 'x',
        screenName: 'OpenAI',
      }),
    ).toThrow('social_user_id_required');
  });

  it('creates social dto with importViaJson flag', () => {
    const dto = importRowToCreateDto(socialRow);
    expect(dto.kind).toBe(SOURCE_KIND.SOCIAL);
    expect(dto.importViaJson).toBe(true);
    expect(dto.config.userId).toBe('4398626122');
  });

  it('exports importable social row without runtime fields', () => {
    const exported = sourceRowToImportExport({
      id: '507f1f77bcf86cd799439011',
      kind: 'social',
      displayName: 'OpenAI',
      note: '官方账号',
      enabled: false,
      fingerprint: 'social|x|4398626122',
      config: socialConfig,
      crawl: {
        cursor: '123',
        lastSuccessAt: '2026-01-01T00:00:00.000Z',
        lastErrorAt: null,
        lastError: '',
      },
      sourceProfile: {
        summary: 'OpenAI 官方 X',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    });

    expect(exported.id).toBe('507f1f77bcf86cd799439011');
    expect(exported.config).toEqual(socialConfig);
    expect(exported).not.toHaveProperty('fingerprint');
    expect(exported).not.toHaveProperty('crawl');
    expect(exported.sourceProfile).not.toHaveProperty('updatedAt');
  });

  it('round-trips create dto from export row', () => {
    const exported = sourceRowToImportExport({
      kind: 'social',
      displayName: 'OpenAI',
      enabled: false,
      config: socialConfig,
      sourceProfile: socialRow.sourceProfile,
    });
    const dto = importRowToCreateDto(exported as unknown as Record<string, unknown>);
    expect(dto.config.userId).toBe('4398626122');
    expect(dto.importViaJson).toBe(true);
  });

  it('blocks immutable social userId on update import', () => {
    const imported = parseSocialImportFields(socialConfig);
    expect(() =>
      assertSocialImportMatchesExisting(imported, { platform: 'x', userId: '999' }),
    ).toThrow('social_user_id_immutable');
  });

  it('builds social update patch from full import row', () => {
    const patch = importRowToUpdateDto(SOURCE_KIND.SOCIAL, socialRow);
    expect(patch.config?.screenName).toBe('OpenAI');
    expect(patch.config?.profileUrl).toBe('https://x.com/OpenAI');
  });

  it('dedupes import via fingerprint from config', () => {
    const fps = importRowFingerprintCandidates({
      kind: 'social',
      config: socialConfig,
    });
    expect(fps).toContain('social|x|4398626122');
    expect(fingerprintFromRow(SOURCE_KIND.SOCIAL, socialConfig)).toBe('social|x|4398626122');
  });
});

describe('sources-json-io web import/export', () => {
  const webConfig = {
    url: 'https://www.yiyang.gov.cn/notice/',
    mode: 'list',
    listItemSelector: '.news-list li',
    linkSelector: 'a',
    titleSelector: 'a',
    summarySelector: '.summary',
    publishedAtSelector: 'time',
    includePatterns: ['yiyang.gov.cn/notice'],
    excludePatterns: ['video'],
  };

  const webRow = {
    kind: 'web',
    displayName: 'Yiyang Government Notices',
    enabled: false,
    pollIntervalSec: 3600,
    config: webConfig,
    sourceProfile: {
      summary: '益阳市政府公告列表',
      geoMarkets: ['cn'],
      verticals: ['domestic-policy'],
      industries: ['policy'],
      languages: ['zh-CN'],
      contentTypes: ['official-update'],
      sourceRole: 'government',
      confidence: 'manual',
    },
  };

  it('creates web dto from import row', () => {
    const dto = importRowToCreateDto(webRow);
    expect(dto.kind).toBe(SOURCE_KIND.WEB);
    expect(dto.config.url).toBe('https://www.yiyang.gov.cn/notice/');
    expect(dto.config.mode).toBe('list');
    expect(dto.config.includePatterns).toEqual(['yiyang.gov.cn/notice']);
  });

  it('exports importable web row without runtime fields', () => {
    const exported = sourceRowToImportExport({
      id: '507f1f77bcf86cd799439012',
      kind: 'web',
      displayName: 'Yiyang Government Notices',
      enabled: false,
      fingerprint: 'web|https://www.yiyang.gov.cn/notice',
      pollIntervalSec: 3600,
      config: webConfig,
      crawl: {
        contentHash: 'abc',
        lastSuccessAt: '2026-01-01T00:00:00.000Z',
        lastErrorAt: null,
        lastError: '',
      },
      sourceProfile: {
        summary: '益阳市政府公告列表',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    });

    expect(exported.id).toBe('507f1f77bcf86cd799439012');
    expect(exported.config).toEqual(webConfig);
    expect(exported).not.toHaveProperty('fingerprint');
    expect(exported).not.toHaveProperty('crawl');
    expect(exported.config).not.toHaveProperty('lastContentHash');
    expect(exported.config).not.toHaveProperty('contentHash');
    expect(exported.sourceProfile).not.toHaveProperty('updatedAt');
  });

  it('builds web update patch from full import row', () => {
    const patch = importRowToUpdateDto(SOURCE_KIND.WEB, webRow);
    expect(patch.config?.url).toBe('https://www.yiyang.gov.cn/notice/');
    expect(patch.config?.mode).toBe('list');
    expect(patch.config?.excludePatterns).toEqual(['video']);
  });
});

describe('sources-json-io rss import/export', () => {
  const rssConfig = { feedUrl: 'https://example.com/feed.xml', siteUrl: 'https://example.com' };

  it('creates rss dto from import row', () => {
    const dto = importRowToCreateDto({
      kind: 'rss',
      displayName: 'Example RSS',
      config: rssConfig,
    });
    expect(dto.kind).toBe(SOURCE_KIND.RSS);
    expect(dto.config.feedUrl).toBe('https://example.com/feed.xml');
  });

  it('exports rss row with config only', () => {
    const exported = sourceRowToImportExport({
      kind: 'rss',
      displayName: 'Example RSS',
      config: rssConfig,
      crawl: { lastSuccessAt: '2026-01-01T00:00:00.000Z' },
    });
    expect(exported.config).toEqual(rssConfig);
    expect(exported).not.toHaveProperty('crawl');
  });
});