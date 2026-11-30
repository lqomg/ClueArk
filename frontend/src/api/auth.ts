import { http } from './http';
import type { AuthTokenResponse } from '@/pages/auth/types';

export async function login(body: { account: string; password: string }): Promise<AuthTokenResponse> {
  const { data } = await http.post<AuthTokenResponse>('/auth/login', body);
  return data;
}

export async function sendLoginCode(body: { email: string }): Promise<{ ok: true }> {
  const { data } = await http.post<{ ok: true }>('/auth/login/send-code', body);
  return data;
}

export async function loginWithOtp(body: { email: string; code: string }): Promise<AuthTokenResponse> {
  const { data } = await http.post<AuthTokenResponse>('/auth/login/otp', body);
  return data;
}

export async function sendPhoneLoginCode(body: { phone: string }): Promise<{ ok: true }> {
  const { data } = await http.post<{ ok: true }>('/auth/phone/send-code', body);
  return data;
}

export async function loginWithPhone(body: { phone: string; code: string }): Promise<AuthTokenResponse> {
  const { data } = await http.post<AuthTokenResponse>('/auth/phone/login', body);
  return data;
}

export async function sendBindPhoneCode(body: { phone: string }): Promise<{ ok: true }> {
  const { data } = await http.post<{ ok: true }>('/auth/phone/bind/send-code', body);
  return data;
}

export async function bindPhone(body: { phone: string; code: string }): Promise<AuthTokenResponse> {
  const { data } = await http.post<AuthTokenResponse>('/auth/phone/bind', body);
  return data;
}

export async function sendBindEmailCode(body: { email: string }): Promise<{ ok: true }> {
  const { data } = await http.post<{ ok: true }>('/auth/email/bind/send-code', body);
  return data;
}

export async function bindEmail(body: { email: string; code: string }): Promise<AuthTokenResponse> {
  const { data } = await http.post<AuthTokenResponse>('/auth/email/bind', body);
  return data;
}

export async function loginWithGoogle(body: { idToken: string }): Promise<AuthTokenResponse> {
  const { data } = await http.post<AuthTokenResponse>('/auth/google', body);
  return data;
}

export async function sendRegisterCode(body: { email: string }): Promise<{ ok: true }> {
  const { data } = await http.post<{ ok: true }>('/auth/register/send-code', body);
  return data;
}

export async function register(body: {
  email: string;
  code: string;
  password: string;
  confirmPassword: string;
  acceptTerms: boolean;
}): Promise<AuthTokenResponse> {
  const { data } = await http.post<AuthTokenResponse>('/auth/register', body);
  return data;
}

export async function sendPasswordResetCode(body: { email: string }): Promise<{ ok: true }> {
  const { data } = await http.post<{ ok: true }>('/auth/password-reset/send-code', body);
  return data;
}

export async function exchangeImpersonation(code: string): Promise<AuthTokenResponse & { impersonation: true }> {
  const { data } = await http.post<AuthTokenResponse & { impersonation: true }>(
    '/auth/impersonate/exchange',
    { code },
  );
  return data;
}

export async function confirmPasswordReset(body: {
  email: string;
  code: string;
  newPassword: string;
}): Promise<{ ok: true }> {
  const { data } = await http.post<{ ok: true }>('/auth/password-reset/confirm', body);
  return data;
}

/** Public compliance delete: email + password permanently deletes account (no session) */
export async function deleteAccountByCredentials(body: {
  email: string;
  password: string;
}): Promise<{ ok: true }> {
  const { data } = await http.post<{ ok: true }>('/auth/delete-account', body);
  return data;
}
