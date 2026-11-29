import { SOURCE_KIND } from './source-kind';
import {
  assertSocialImportMatchesExisting,
  importRowToCreateDto,
  importRowToUpdateDto,
  parseSocialImportFields,
  sourceRowToImportExport,
} from './sources-json-io.util';

describe('sources-json-io social import/export', () => {
  const socialRow = {
    kind: 'social',
    displayName: 'OpenAI',
    note: '官方账号',
    enabled: false,
    social: {
      platform: 'x',
      userId: '4398626122',
      screenName: 'OpenAI',
      profileUrl: 'https://x.com/OpenAI',
      bio: 'OpenAI',
    },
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
    const parsed = parseSocialImportFields(socialRow.social);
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
    expect(dto.social?.userId).toBe('4398626122');
  });

  it('exports importable social row without runtime fields', () => {
    const exported = sourceRowToImportExport({
      id: '507f1f77bcf86cd799439011',
      kind: 'social',
      displayName: 'OpenAI',
      note: '官方账号',
      enabled: false,
      fingerprint: 'social|x|4398626122',
      social: {
        platform: 'x',
        userId: '4398626122',
        screenName: 'OpenAI',
        profileUrl: 'https://x.com/OpenAI',
        bio: 'OpenAI',
        lastSeenPostId: '123',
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
    expect(exported.social).toEqual({
      platform: 'x',
      userId: '4398626122',
      screenName: 'OpenAI',
      profileUrl: 'https://x.com/OpenAI',
      bio: 'OpenAI',
    });
    expect(exported).not.toHaveProperty('fingerprint');
    expect(exported.sourceProfile).not.toHaveProperty('updatedAt');
    expect(exported.social).not.toHaveProperty('lastSeenPostId');
  });

  it('round-trips create dto from export row', () => {
    const exported = sourceRowToImportExport({
      kind: 'social',
      displayName: 'OpenAI',
      enabled: false,
      social: socialRow.social,
      sourceProfile: socialRow.sourceProfile,
    });
    const dto = importRowToCreateDto(exported as unknown as Record<string, unknown>);
    expect(dto.social?.userId).toBe('4398626122');
    expect(dto.importViaJson).toBe(true);
  });

  it('blocks immutable social userId on update import', () => {
    const imported = parseSocialImportFields(socialRow.social);
    expect(() =>
      assertSocialImportMatchesExisting(imported, { platform: 'x', userId: '999' }),
    ).toThrow('social_user_id_immutable');
  });

  it('builds social update patch from full import row', () => {
    const patch = importRowToUpdateDto(SOURCE_KIND.SOCIAL, socialRow);
    expect(patch.social?.screenName).toBe('OpenAI');
    expect(patch.social?.profileUrl).toBe('https://x.com/OpenAI');
  });
});

describe('sources-json-io web import/export', () => {
  const webRow = {
    kind: 'web',
    displayName: 'Yiyang Government Notices',
    enabled: false,
    pollIntervalSec: 3600,
    web: {
      url: 'https://www.yiyang.gov.cn/notice/',
      mode: 'list',
      listItemSelector: '.news-list li',
      linkSelector: 'a',
      titleSelector: 'a',
      summarySelector: '.summary',
      publishedAtSelector: 'time',
      includePatterns: ['yiyang.gov.cn/notice'],
      excludePatterns: ['video'],
    },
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
    expect(dto.web?.url).toBe('https://www.yiyang.gov.cn/notice/');
    expect(dto.web?.mode).toBe('list');
    expect(dto.web?.includePatterns).toEqual(['yiyang.gov.cn/notice']);
  });

  it('exports importable web row without runtime fields', () => {
    const exported = sourceRowToImportExport({
      id: '507f1f77bcf86cd799439012',
      kind: 'web',
      displayName: 'Yiyang Government Notices',
      enabled: false,
      fingerprint: 'web|https://www.yiyang.gov.cn/notice',
      pollIntervalSec: 3600,
      web: {
        ...webRow.web,
        lastContentHash: 'abc',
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
    expect(exported.web).toEqual(webRow.web);
    expect(exported).not.toHaveProperty('fingerprint');
    expect(exported.web).not.toHaveProperty('lastContentHash');
    expect(exported.sourceProfile).not.toHaveProperty('updatedAt');
  });

  it('builds web update patch from full import row', () => {
    const patch = importRowToUpdateDto(SOURCE_KIND.WEB, webRow);
    expect(patch.web?.url).toBe('https://www.yiyang.gov.cn/notice/');
    expect(patch.web?.mode).toBe('list');
    expect(patch.web?.excludePatterns).toEqual(['video']);
  });
});
