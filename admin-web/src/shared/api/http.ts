import axios, { type AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { useAuthStore } from '@/features/auth/authStore';
import i18n from '@/i18n';
import { getAdminLocale } from '@/i18n/localeStorage';
import { localizeErrorMessage } from '@/shared/constants/error-messages';
import { normalizeMessage } from '@/shared/utils';

const baseURL = import.meta.env.VITE_API_BASE?.replace(/\/$/, '') || '/api';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function normalizeAndLocalize(message: unknown): string {
  const raw = normalizeMessage(message);
  return typeof raw === 'string' ? localizeErrorMessage(raw) : String(raw);
}

function unwrapBody(status: number, raw: unknown): unknown {
  let body: unknown = raw;
  if (typeof body === 'string') {
    const text = body;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      throw new ApiError(text || 'invalid_json', status);
    }
  }
  if (body == null || typeof body !== 'object') {
    return body;
  }
  const b = body as Record<string, unknown>;
  if ('code' in b && b.code !== 200) {
    throw new ApiError(normalizeAndLocalize(b.message), Number(b.code) || status);
  }
  if ('data' in b) {
    return b.data;
  }
  return body;
}

export const http = axios.create({
  baseURL,
  headers: { Accept: 'application/json' },
});

http.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = useAuthStore.getState().token;
  if (token) {
    config.headers.set('Authorization', `Bearer ${token}`);
  }
  const locale = getAdminLocale();
  config.headers.set('Accept-Language', locale);
  config.headers.set('x-lang', locale);
  const data = config.data;
  if (data != null && !(data instanceof FormData) && !config.headers.get('Content-Type')) {
    config.headers.set('Content-Type', 'application/json');
  }
  return config;
});

http.interceptors.response.use(
  (response: AxiosResponse) => {
    const inner = unwrapBody(response.status, response.data);
    response.data = inner;
    return response;
  },
  (error: AxiosError<Record<string, unknown>>) => {
    const res = error.response;
    const status = res?.status ?? 0;
    if (status === 401) {
      useAuthStore.getState().clear();
      if (typeof window !== 'undefined') {
        const path = window.location.pathname;
        if (!path.startsWith('/login')) {
          const next = encodeURIComponent(path + window.location.search);
          window.location.replace(`/login?from=${next}`);
        }
      }
    }
    if (res?.data !== undefined) {
      try {
        unwrapBody(status, res.data);
      } catch (e) {
        if (e instanceof ApiError) return Promise.reject(e);
      }
      const msg = normalizeAndLocalize(
        typeof res.data === 'object' && res.data !== null && 'message' in res.data
          ? (res.data as { message: unknown }).message
          : res.data,
      );
      return Promise.reject(new ApiError(msg, status));
    }
    return Promise.reject(new ApiError(error.message || i18n.t('common.networkError'), status));
  },
);

export function toUser(raw: Record<string, unknown>): import('@/shared/types').AdminUser {
  const id = String(raw.id ?? raw._id ?? '');
  return {
    id,
    email: String(raw.email ?? ''),
    phone: typeof raw.phone === 'string' ? raw.phone : undefined,
    username: String(raw.username ?? ''),
    role: String(raw.role ?? 'user') as import('@/shared/types').AdminUser['role'],
    isActive: raw.isActive !== false,
    timeZone: typeof raw.timeZone === 'string' ? raw.timeZone : undefined,
    locale: typeof raw.locale === 'string' ? raw.locale : undefined,
    hasGoogle: raw.hasGoogle === true,
    hasPhone: raw.hasPhone === true,
    hasPassword: raw.hasPassword === true,
    monitorCount: typeof raw.monitorCount === 'number' ? raw.monitorCount : undefined,
    deviceCount: typeof raw.deviceCount === 'number' ? raw.deviceCount : undefined,
    lastSeenAt: raw.lastSeenAt ? String(raw.lastSeenAt) : null,
    createdAt: raw.createdAt ? String(raw.createdAt) : undefined,
    updatedAt: raw.updatedAt ? String(raw.updatedAt) : undefined,
  };
}

function toUserDevice(raw: Record<string, unknown>): import('@/shared/types').AdminUserDevice {
  const pushHealthRaw = String(raw.pushHealth ?? '').trim();
  const pushHealth =
    pushHealthRaw === 'muted' ||
    pushHealthRaw === 'token_invalid' ||
    pushHealthRaw === 'disabled' ||
    pushHealthRaw === 'no_token' ||
    pushHealthRaw === 'ok'
      ? pushHealthRaw
      : 'ok';
  return {
    id: String(raw.id ?? raw._id ?? ''),
    deviceId: String(raw.deviceId ?? ''),
    platform: String(raw.platform ?? ''),
    channel: String(raw.channel ?? ''),
    enabled: raw.enabled !== false,
    notificationEnabled: raw.notificationEnabled !== false,
    appVersion: String(raw.appVersion ?? ''),
    osVersion: String(raw.osVersion ?? ''),
    hasToken: raw.hasToken === true,
    tokenLast4: typeof raw.tokenLast4 === 'string' ? raw.tokenLast4 : null,
    lastPushError: String(raw.lastPushError ?? '').trim(),
    tokenInvalidAt: raw.tokenInvalidAt ? String(raw.tokenInvalidAt) : null,
    pushHealth,
    lastSeenAt: raw.lastSeenAt ? String(raw.lastSeenAt) : null,
    createdAt: raw.createdAt ? String(raw.createdAt) : undefined,
    updatedAt: raw.updatedAt ? String(raw.updatedAt) : undefined,
  };
}

export function toUserDetail(
  raw: Record<string, unknown>,
): import('@/shared/types').AdminUserDetail {
  const devicesRaw = Array.isArray(raw.devices) ? raw.devices : [];
  return {
    ...toUser(raw),
    devices: devicesRaw
      .filter((d): d is Record<string, unknown> => !!d && typeof d === 'object')
      .map((d) => toUserDevice(d)),
  };
}
