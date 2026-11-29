import {
  copySlotNeedsTranslation,
  hasOfficialZhCnCopy,
  normalizeMonitorDescriptionI18n,
  normalizeMonitorTitleI18n,
  pickCanonicalDescription,
  pickCanonicalTitle,
  resolveMonitorDescriptionI18n,
  resolveMonitorTitleI18n,
  seedMonitorCopyI18n,
} from './monitor-title-i18n.util';

describe('monitor-title-i18n.util', () => {
  it('resolves title locale → en → zh-CN → fallback', () => {
    expect(
      resolveMonitorTitleI18n({ en: 'EN', 'zh-CN': 'ZH' }, 'ja', 'Fallback'),
    ).toBe('EN');
    expect(resolveMonitorTitleI18n({ 'zh-CN': 'ZH' }, 'ja', 'Fallback')).toBe('ZH');
    expect(resolveMonitorTitleI18n({}, 'en', 'Fallback')).toBe('Fallback');
    expect(resolveMonitorTitleI18n({ ja: '  JA  ' }, 'ja', 'Fallback')).toBe('JA');
  });

  it('resolves description with 4000 cap and same fallback chain', () => {
    expect(
      resolveMonitorDescriptionI18n({ en: 'EN-D', 'zh-CN': '中文描述' }, 'zh-CN', 'fb'),
    ).toBe('中文描述');
    expect(resolveMonitorDescriptionI18n({ en: 'EN-D' }, 'ja', 'fb')).toBe('EN-D');
    expect(resolveMonitorDescriptionI18n({}, 'zh-CN', '原文')).toBe('原文');
  });

  it('normalizes description length to 4000', () => {
    const long = 'x'.repeat(5000);
    expect(normalizeMonitorDescriptionI18n({ en: long }).en?.length).toBe(4000);
    expect(normalizeMonitorTitleI18n({ en: long }).en?.length).toBe(200);
  });

  it('treats leftover English in non-source slots as needing translation', () => {
    const leftover =
      'Monitoring gold market dynamics—spot and futures prices, macro drivers, central bank demand';
    expect(copySlotNeedsTranslation(leftover, 'zh-CN', 'en')).toBe(true);
    expect(copySlotNeedsTranslation(leftover, 'ko', 'en')).toBe(true);
    expect(copySlotNeedsTranslation(leftover, 'en', 'en')).toBe(false);
    expect(copySlotNeedsTranslation('黄金市场及相关ETF', 'zh-CN', 'en')).toBe(false);
    expect(copySlotNeedsTranslation('', 'ja', 'en')).toBe(true);
  });

  it('treats kanji-only text in ja slot (zh-CN source) as needing translation', () => {
    expect(copySlotNeedsTranslation('半导体光通讯与算力行情分析', 'ja', 'zh-CN')).toBe(true);
    expect(copySlotNeedsTranslation('半導体と光通信の動向を追跡する', 'ja', 'zh-CN')).toBe(false);
    expect(copySlotNeedsTranslation('半导体光通讯与算力行情分析', 'zh-CN', 'zh-CN')).toBe(false);
  });

  it('seeds copy into detected locale', () => {
    const seeded = seedMonitorCopyI18n('Trump Watch', 'Tracks Trump speeches');
    expect(seeded.titleI18n.en).toBe('Trump Watch');
    expect(seeded.descriptionI18n.en).toContain('Trump');
    expect(seeded.titleI18n['zh-CN']).toBeUndefined();
  });

  it('hasOfficialZhCnCopy requires both zh-CN fields', () => {
    expect(
      hasOfficialZhCnCopy({ 'zh-CN': '特朗普' }, { 'zh-CN': '描述' }),
    ).toBe(true);
    expect(hasOfficialZhCnCopy({ 'zh-CN': '特朗普' }, {})).toBe(false);
    expect(hasOfficialZhCnCopy({}, { 'zh-CN': '描述' })).toBe(false);
  });

  it('pickCanonical prefers en then zh-CN', () => {
    expect(pickCanonicalTitle({ en: 'EN', 'zh-CN': '中' }, 'fb')).toBe('EN');
    expect(pickCanonicalDescription({ 'zh-CN': '中描' }, 'fb')).toBe('中描');
  });
});
