/** 运营模拟登录：一次性兑换码与短期 JWT，不失效用户既有会话 */

export const IMPERSONATION_JWT_TYP = 'impersonation';

/** 兑换码有效期：避免 JWT 出现在 URL / 历史记录 */
export const IMPERSONATION_CODE_TTL_SEC = 60;

/** 模拟会话 JWT 有效期；不影响用户自己的 token */
export const IMPERSONATION_TOKEN_TTL = '30m';
export const IMPERSONATION_TOKEN_TTL_SEC = 30 * 60;

/** 官方监控挂靠的系统用户；默认同 OfficialMonitorsAdminService */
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
