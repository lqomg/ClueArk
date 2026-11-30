import {
  normalizeLocale,
  resolveAppDefaultLocale,
  type SupportedLocale,
} from './locale.utils';
import { FALLBACK_APP_TIME_ZONE, isValidIanaTimeZone } from './timezone.utils';
import type { JwtValidatedUser } from '../../modules/auth/strategies/jwt.strategy';

export type ViewerRequestHeaders = {
  'x-lang'?: string | string[];
  'accept-language'?: string | string[];
  'x-time-zone'?: string | string[];
  [key: string]: string | string[] | undefined;
};

function headerFirst(raw: string | string[] | undefined): string {
  if (Array.isArray(raw)) return String(raw[0] ?? '').trim();
  return String(raw ?? '').trim();
}

/** 从 Accept-Language 取首个语言标签（忽略 q 权重细排）。 */
export function parseAcceptLanguagePrimary(raw: string | null | undefined): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  const first = s.split(',')[0]?.trim() ?? '';
  const tag = first.split(';')[0]?.trim() ?? '';
  return tag;
}

/**
 * 工作台/个性化内容语言：已登录优先账号 locale。
 * 官网临时切语言不要改这条全局规则。
 */
export function resolveViewerLocale(
  user: JwtValidatedUser | null | undefined,
  headers: ViewerRequestHeaders | null | undefined,
  defaultLocaleRaw?: string | null,
): SupportedLocale {
  const fallback = resolveAppDefaultLocale(defaultLocaleRaw ?? undefined);
  const fromUser = String(user?.locale ?? '').trim();
  if (fromUser) return normalizeLocale(fromUser);
  const xLang = headerFirst(headers?.['x-lang']);
  if (xLang) return normalizeLocale(xLang);
  const accept = parseAcceptLanguagePrimary(headerFirst(headers?.['accept-language']));
  if (accept) return normalizeLocale(accept);
  return fallback;
}

/**
 * 当前界面语言：优先 x-lang（含官网 session 覆盖）。
 * 仅用于公开营销面（如官方专题目录），避免 UI 英文、卡片仍跟账号中文。
 */
export function resolveActiveUiLocale(
  headers: ViewerRequestHeaders | null | undefined,
  defaultLocaleRaw?: string | null,
): SupportedLocale {
  const fallback = resolveAppDefaultLocale(defaultLocaleRaw ?? undefined);
  const xLang = headerFirst(headers?.['x-lang']);
  if (xLang) return normalizeLocale(xLang);
  const accept = parseAcceptLanguagePrimary(headerFirst(headers?.['accept-language']));
  if (accept) return normalizeLocale(accept);
  return fallback;
}

export function resolveViewerTimeZone(
  headers: ViewerRequestHeaders | null | undefined,
  defaultTimeZoneRaw?: string | null,
): string {
  const fromHeader = headerFirst(headers?.['x-time-zone']);
  if (fromHeader && isValidIanaTimeZone(fromHeader)) return fromHeader;
  const fromSettings = String(defaultTimeZoneRaw ?? '').trim();
  if (fromSettings && isValidIanaTimeZone(fromSettings)) return fromSettings;
  return FALLBACK_APP_TIME_ZONE;
}

export type ViewerContext = {
  userId: string | null;
  locale: SupportedLocale;
  timeZone: string;
};

export function resolveViewerContext(
  user: JwtValidatedUser | null | undefined,
  headers: ViewerRequestHeaders | null | undefined,
  defaults?: { locale?: string | null; timeZone?: string | null },
): ViewerContext {
  const userId = String(user?.userId ?? '').trim() || null;
  return {
    userId,
    locale: resolveViewerLocale(user, headers, defaults?.locale),
    timeZone: resolveViewerTimeZone(headers, defaults?.timeZone),
  };
}
