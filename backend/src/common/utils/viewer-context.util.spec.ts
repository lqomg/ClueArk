import {
  parseAcceptLanguagePrimary,
  resolveActiveUiLocale,
  resolveViewerContext,
  resolveViewerLocale,
  resolveViewerTimeZone,
} from './viewer-context.util';

describe('viewer-context.util', () => {
  describe('parseAcceptLanguagePrimary', () => {
    it('returns first language tag', () => {
      expect(parseAcceptLanguagePrimary('zh-CN,zh;q=0.9,en;q=0.8')).toBe('zh-CN');
    });
  });

  describe('resolveViewerLocale', () => {
    it('prefers user.locale over headers', () => {
      expect(
        resolveViewerLocale(
          { userId: 'u1', role: 'user', locale: 'ja' },
          { 'x-lang': 'zh-CN' },
          'en',
        ),
      ).toBe('ja');
    });

    it('uses x-lang for guests', () => {
      expect(resolveViewerLocale(null, { 'x-lang': 'ko' }, 'en')).toBe('ko');
    });

    it('falls back to Accept-Language then default', () => {
      expect(
        resolveViewerLocale(null, { 'accept-language': 'zh-CN,en;q=0.8' }, 'en'),
      ).toBe('zh-CN');
      expect(resolveViewerLocale(null, {}, 'ja')).toBe('ja');
      expect(resolveViewerLocale(null, {}, 'invalid')).toBe('en');
    });
  });

  describe('resolveActiveUiLocale', () => {
    it('prefers x-lang over Accept-Language', () => {
      expect(
        resolveActiveUiLocale(
          { 'x-lang': 'en', 'accept-language': 'zh-CN,en;q=0.8' },
          'ja',
        ),
      ).toBe('en');
    });
  });

  describe('resolveViewerTimeZone', () => {
    it('uses valid x-time-zone', () => {
      expect(resolveViewerTimeZone({ 'x-time-zone': 'America/New_York' }, 'Asia/Shanghai')).toBe(
        'America/New_York',
      );
    });

    it('rejects invalid header and uses settings then fallback', () => {
      expect(resolveViewerTimeZone({ 'x-time-zone': 'Not/AZone' }, 'Europe/Paris')).toBe(
        'Europe/Paris',
      );
      expect(resolveViewerTimeZone({ 'x-time-zone': 'Not/AZone' }, 'bad')).toBe('Asia/Shanghai');
    });
  });

  describe('resolveViewerContext', () => {
    it('returns null userId for guests', () => {
      const ctx = resolveViewerContext(null, { 'x-lang': 'zh-CN', 'x-time-zone': 'Asia/Tokyo' }, {
        locale: 'en',
        timeZone: 'Asia/Shanghai',
      });
      expect(ctx).toEqual({
        userId: null,
        locale: 'zh-CN',
        timeZone: 'Asia/Tokyo',
      });
    });
  });
});
