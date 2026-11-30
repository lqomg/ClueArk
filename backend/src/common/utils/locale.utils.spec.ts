import {
  detectTextLocale,
  normalizeLocale,
  textLooksLikeLocale,
} from './locale.utils';

describe('detectTextLocale', () => {
  it('detects English', () => {
    expect(
      detectTextLocale('Trump administration drafting ban on Chinese data center devices, sources say'),
    ).toBe('en');
  });

  it('detects Simplified Chinese', () => {
    expect(detectTextLocale('谷歌发布三款新 AI 模型，含 Gemini 3.6 Flash 提升性能')).toBe('zh-CN');
  });

  it('detects Japanese when kana present', () => {
    expect(
      detectTextLocale('トランプ政権が中国製データセンター機器の禁輸を検討していると報じられた'),
    ).toBe('ja');
  });

  it('detects Korean', () => {
    expect(
      detectTextLocale('트럼프 행정부가 중국산 데이터센터 장비 금지를 추진 중이라고 소식통이 전했다'),
    ).toBe('ko');
  });

  it('falls back to en for empty or short text', () => {
    expect(detectTextLocale('')).toBe('en');
    expect(detectTextLocale('OK')).toBe('en');
  });
});

describe('textLooksLikeLocale', () => {
  it('detects Simplified Chinese', () => {
    expect(
      textLooksLikeLocale('谷歌发布三款新 AI 模型，含 Gemini 3.6 Flash', 'zh-CN'),
    ).toBe(true);
    expect(
      textLooksLikeLocale('Google expands Gemini lineup with cheaper models', 'zh-CN'),
    ).toBe(false);
  });

  it('accepts Chinese titles dominated by Latin brand names', () => {
    // Old Latin-ratio heuristic returned false; plain-text cache never saved; official backfill kept hitting LLM
    expect(
      textLooksLikeLocale('Google Gemini 与 DeepMind 模型、API 及弃用跟踪', 'zh-CN'),
    ).toBe(true);
    expect(
      textLooksLikeLocale(
        'Google Gemini and DeepMind model, API, and deprecation tracking',
        'zh-CN',
      ),
    ).toBe(false);
  });

  it('detects English', () => {
    expect(
      textLooksLikeLocale('Google expands Gemini lineup with cheaper models today', 'en'),
    ).toBe(true);
    expect(textLooksLikeLocale('阿里开源通义千问最新版本并提升性能表现', 'en')).toBe(false);
  });

  it('treats short mixed text as already matching', () => {
    expect(textLooksLikeLocale('OK', 'zh-CN')).toBe(true);
    expect(textLooksLikeLocale('GPT-5', 'ja')).toBe(true);
  });

  it('requires kana for Japanese (pure kanji text is not Japanese)', () => {
    expect(
      textLooksLikeLocale('谷歌发布三款新模型并含多项性能提升与价格调整说明', 'ja'),
    ).toBe(false);
    expect(
      textLooksLikeLocale('トランプ政権が中国製データセンター機器の禁輸を検討している', 'ja'),
    ).toBe(true);
  });
});

describe('normalizeLocale', () => {
  it('maps zh variants', () => {
    expect(normalizeLocale('zh')).toBe('zh-CN');
    expect(normalizeLocale('zh-TW')).toBe('zh-CN');
  });
});
