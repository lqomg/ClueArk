import type { NavigateFunction } from 'react-router-dom';
import { ApiError } from '@/api/http';
import { changeWebLanguage } from '@/i18n';
import type { AuthTokenResponse } from '@/pages/auth/types';
import { authUserFromTokenResponse, useAuthStore } from '@/stores/authStore';

export const authErrBoxClass =
  'rounded-2xl border border-ark-danger/30 bg-ark-danger/10 px-4 py-3 text-sm text-ark-danger';

export const authOkBoxClass =
  'rounded-2xl border border-ark-green-text/30 bg-ark-green-tint/70 px-4 py-3 text-sm text-ark-green-text';

/** Start frontend countdown on backend 429 OTP rate limit */
export function isOtpRateLimitedError(err: unknown): boolean {
  return err instanceof ApiError && err.status === 429;
}

/** Backend 409 on register send-code: email already registered */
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

/** Login entry: public home + AuthDialog (no standalone /login page) */
export function publicLoginPath(from?: string | null): string {
  const params = new URLSearchParams();
  params.set('auth', 'login');
  const redirect = (from ?? '').trim();
  if (redirect && redirect !== '/' && !redirect.startsWith('/login')) {
    params.set('from', redirect);
  }
  return `/?${params.toString()}`;
}

/** Email register entry: public home dialog (no standalone /register page) */
export function publicRegisterPath(homePath: string = '/'): string {
  const params = new URLSearchParams({ auth: 'register' });
  if (homePath === '/' || homePath === '') return `/?${params.toString()}`;
  const base = homePath.endsWith('/') ? homePath.slice(0, -1) : homePath;
  return `${base}?${params.toString()}`;
}
