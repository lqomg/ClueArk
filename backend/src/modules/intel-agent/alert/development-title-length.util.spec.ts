import { developmentTitleLengthRule } from './development-title-length.util';

describe('developmentTitleLengthRule', () => {
  it('returns locale-specific soft caps', () => {
    expect(developmentTitleLengthRule('en')).toContain('hard cap 140 characters');
    expect(developmentTitleLengthRule('zh-CN')).toContain('硬上限 80 字');
    expect(developmentTitleLengthRule('ja')).toContain('上限 80 字');
    expect(developmentTitleLengthRule('ko')).toContain('상한 100자');
  });

  it('forbids ellipsis padding in every locale', () => {
    for (const locale of ['en', 'zh-CN', 'ja', 'ko'] as const) {
      const rule = developmentTitleLengthRule(locale);
      expect(rule).toMatch(/…|ellipsis/);
    }
  });
});
