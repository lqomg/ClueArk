/** Ops impersonation: one-time code and short JWT; does not invalidate user session */

export const IMPERSONATION_JWT_TYP = 'impersonation';

/** Exchange code TTL: avoid JWT in URL/history */
export const IMPERSONATION_CODE_TTL_SEC = 60;

/** Impersonation JWT TTL; does not affect the user's own token */
export const IMPERSONATION_TOKEN_TTL = '30m';
export const IMPERSONATION_TOKEN_TTL_SEC = 30 * 60;

/** System user hosting official monitors; default matches OfficialMonitorsAdminService */
export const DEFAULT_SYSTEM_USER_EMAIL = 'system@clueark.local';

export function normalizeSystemUserEmail(raw: string | undefined | null): string {
  return String(raw ?? DEFAULT_SYSTEM_USER_EMAIL).trim().toLowerCase();
}

export function isSystemUserEmail(
  email: string | undefined | null,
  configured?: string | null,
): boolean {
  const target = String(email ?? '').trim().toLowerCase();
  return Boolean(target) && target === normalizeSystemUserEmail(configured);
}
