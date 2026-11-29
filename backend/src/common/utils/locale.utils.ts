export const SUPPORTED_LOCALES = ['en', 'zh-CN', 'ja', 'ko'] as const;

export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export const FALLBACK_APP_LOCALE: SupportedLocale = 'en';

/** LLM prompt 中的目标语言名称（提示词为中文，语言名用中文） */
export const LOCALE_OUTPUT_LABEL: Record<SupportedLocale, string> = {
  en: '英语',
  'zh-CN': '简体中文',
  ja: '日语',
  ko: '韩语',
};

export function normalizeLocale(raw: string | null | undefined): SupportedLocale {
  const s = (raw ?? '').trim();
  if (!s) return FALLBACK_APP_LOCALE;
  if (s === 'en' || /^en-/i.test(s)) return 'en';
  if (s === 'zh-CN' || s === 'zh' || /^zh-/i.test(s)) return 'zh-CN';
  if (s === 'ja' || /^ja-/i.test(s)) return 'ja';
  if (s === 'ko' || /^ko-/i.test(s)) return 'ko';
  return FALLBACK_APP_LOCALE;
}

export function isSupportedLocale(raw: string): raw is SupportedLocale {
  return (SUPPORTED_LOCALES as readonly string[]).includes(raw);
}

export function resolveAppDefaultLocale(fromEnv: string | undefined): SupportedLocale {
  const trimmed = fromEnv?.trim();
  if (trimmed && isSupportedLocale(trimmed)) return trimmed;
  return FALLBACK_APP_LOCALE;
}

type ScriptCounts = {
  cjk: number;
  kana: number;
  hangul: number;
  latin: number;
  scored: number;
};

function countScripts(text: string): ScriptCounts {
  const letters = text.replace(/\s+/g, '');
  const cjk = (letters.match(/[\u4e00-\u9fff]/g) ?? []).length;
  const kana = (letters.match(/[\u3040-\u30ff]/g) ?? []).length;
  const hangul = (letters.match(/[\uac00-\ud7af]/g) ?? []).length;
  const latin = (letters.match(/[A-Za-z]/g) ?? []).length;
  return { cjk, kana, hangul, latin, scored: cjk + kana + hangul + latin };
}

/**
 * 启发式：正文是否已像目标语言（跳过空翻 / 译后验收 / 短文本缓存门禁共用）。
 * 短文本（scored < 8）偏宽松。中日韩比例忽略拉丁专有名词，避免
 * 「Google Gemini 与 DeepMind 模型…」这类译文因品牌英文占比过高被拒、无法落缓存。
 */
export function textLooksLikeLocale(text: string, locale: SupportedLocale): boolean {
  const s = text.trim();
  if (!s) return true;
  const { cjk, kana, hangul, latin, scored } = countScripts(s);
  if (scored < 8) return true;
  const asian = cjk + kana + hangul;

  switch (locale) {
    case 'zh-CN':
      // 无汉字则不像中文；有汉字时用 CJK/亚洲文字比，不把 Google/API 等拉丁字母算进分母
      if (cjk === 0) return false;
      if (asian > 0) return kana === 0 && hangul / asian < 0.1 && cjk / asian >= 0.7;
      return false;
    case 'ja':
      // 必须含假名：纯汉字文本更可能是中文
      return kana > 0 && asian > 0 && (cjk + kana) / asian >= 0.35;
    case 'ko':
      return hangul > 0 && asian > 0 && hangul / asian >= 0.35;
    case 'en':
    default:
      return latin / scored >= 0.55 && cjk / scored < 0.2 && hangul / scored < 0.2;
  }
}

/**
 * 落库 locale：优先采用请求语，但正文脚本不像该语时改用脚本检测，
 * 避免「标 zh-CN、写英文」导致读路径永久跳过翻译。
 */
export function resolvePersistLocale(
  title: string,
  summary: string,
  requestedRaw?: string | null,
): SupportedLocale {
  const raw = String(requestedRaw ?? '').trim();
  const requested = raw ? normalizeLocale(raw) : FALLBACK_APP_LOCALE;
  const t = String(title ?? '').trim();
  const s = String(summary ?? '').trim();
  if (
    (!t || textLooksLikeLocale(t, requested)) &&
    (!s || textLooksLikeLocale(s, requested))
  ) {
    return requested;
  }
  return detectTextLocale(`${t}\n${s}`);
}

/**
 * 启发式检测规范文本自身语言（写入 developments.locale）。
 * 无法判断时回退 FALLBACK_APP_LOCALE（en）。
 */
export function detectTextLocale(text: string): SupportedLocale {
  const s = text.trim();
  if (!s) return FALLBACK_APP_LOCALE;
  const { cjk, kana, hangul, latin, scored } = countScripts(s);
  if (scored < 8) return FALLBACK_APP_LOCALE;

  const koShare = hangul / scored;
  const jaShare = (cjk + kana) / scored;
  const zhShare = cjk / scored;
  const enShare = latin / scored;

  if (koShare >= 0.35) return 'ko';
  if (kana > 0 && jaShare >= 0.35) return 'ja';
  if (zhShare >= 0.35 && kana === 0 && hangul / scored < 0.1) return 'zh-CN';
  if (enShare >= 0.55 && zhShare < 0.2 && hangul / scored < 0.2) return 'en';
  return FALLBACK_APP_LOCALE;
}
