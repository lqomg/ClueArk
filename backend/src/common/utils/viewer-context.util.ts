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

/** First language tag from Accept-Language (ignore q-weight ordering). */
export function parseAcceptLanguagePrimary(raw: string | null | undefined): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  const first = s.split(',')[0]?.trim() ?? '';
  const tag = first.split(';')[0]?.trim() ?? '';
  return tag;
}

/**
   * Workbench/personalized content locale: prefer account locale when signed in.
   * Do not change this global rule for temporary marketing locale switches.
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
 * Current UI locale: prefer x-lang (includes marketing session override).
 * Public marketing only (e.g. official catalog)—avoid English UI with Chinese account cards.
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
