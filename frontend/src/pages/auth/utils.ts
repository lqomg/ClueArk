import type { NavigateFunction } from 'react-router-dom';
import { ApiError } from '@/api/http';
import { changeWebLanguage } from '@/i18n';
import type { AuthTokenResponse } from '@/pages/auth/types';
import { authUserFromTokenResponse, useAuthStore } from '@/stores/authStore';

export const authErrBoxClass =
  'rounded-2xl border border-ark-danger/30 bg-ark-danger/10 px-4 py-3 text-sm text-ark-danger';

export const authOkBoxClass =
  'rounded-2xl border border-ark-green-text/30 bg-ark-green-tint/70 px-4 py-3 text-sm text-ark-green-text';

/** 后端 429 发码限流时启动前端倒计时 */
export function isOtpRateLimitedError(err: unknown): boolean {
  return err instanceof ApiError && err.status === 429;
}

/** 注册发码时后端返回 409：该邮箱已注册 */
export function isEmailAlreadyRegisteredError(err: unknown): boolean {
  return err instanceof ApiError && err.status === 409;
}

export async function applySessionAndNavigate(
  data: AuthTokenResponse,
  setSession: ReturnType<typeof useAuthStore.getState>['setSession'],
  navigate: NavigateFunction,
  from?: string,
): Promise<void> {
  const user = authUserFromTokenResponse(data);
  setSession(data.access_token, user);
  changeWebLanguage(user.locale);
  navigate(from || '/app/home', { replace: true });
}

/** 登录入口：公开首页 + AuthDialog（不再使用独立 /login 全页） */
export function publicLoginPath(from?: string | null): string {
  const params = new URLSearchParams();
  params.set('auth', 'login');
  const redirect = (from ?? '').trim();
  if (redirect && redirect !== '/' && !redirect.startsWith('/login')) {
    params.set('from', redirect);
  }
  return `/?${params.toString()}`;
}

/** 邮箱注册入口：公开首页弹层（不再使用独立 /register 全页） */
export function publicRegisterPath(homePath: string = '/'): string {
  const params = new URLSearchParams({ auth: 'register' });
  if (homePath === '/' || homePath === '') return `/?${params.toString()}`;
  const base = homePath.endsWith('/') ? homePath.slice(0, -1) : homePath;
  return `${base}?${params.toString()}`;
}
