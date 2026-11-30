import axios, { type AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { useAuthStore } from '@/stores/authStore';
import { getRequestLocale } from '@/lib/localeStorage';
import { getDeviceTimeZone } from '@/lib/datetime';
import { resolveApiBase } from '@/lib/api-base';
import { tr } from '@/i18n/tr';

const baseURL = resolveApiBase();

function looksLikeHtml(text: string): boolean {
  const head = text.trimStart().slice(0, 32).toLowerCase();
  return head.startsWith('<!doctype') || head.startsWith('<html');
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function normalizeMessage(message: unknown): string {
  if (typeof message === 'string') return message;
  if (Array.isArray(message)) return message.map((m) => String(m)).join('；');
  if (message && typeof message === 'object' && 'message' in message) {
    return normalizeMessage((message as { message: unknown }).message);
  }
  return tr('http.requestFailed');
}

function unwrapBody(status: number, raw: unknown): unknown {
  let body: unknown = raw;
  if (typeof body === 'string') {
    const text = body;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      if (looksLikeHtml(text)) {
        throw new ApiError(tr('http.unexpectedHtml'), status);
      }
      throw new ApiError(text || tr('http.invalidJson'), status);
    }
  }
  if (body == null || typeof body !== 'object') {
    return body;
  }
  const b = body as Record<string, unknown>;
  if ('code' in b && b.code !== 200) {
    throw new ApiError(normalizeMessage(b.message), Number(b.code) || status);
  }
  if ('data' in b) {
    return b.data;
  }
  return body;
}

export const http = axios.create({
  baseURL,
  headers: {
    Accept: 'application/json',
  },
});

http.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = useAuthStore.getState().token;
  if (token) {
    config.headers.set('Authorization', `Bearer ${token}`);
  }
  const locale = getRequestLocale();
  config.headers.set('Accept-Language', locale);
  config.headers.set('x-lang', locale);
  config.headers.set('x-time-zone', getDeviceTimeZone());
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
    // Clear session and redirect on 401 only when request had token (expired session); guest 401 throws only
    const hadAuthToken = Boolean(error.config?.headers?.get?.('Authorization'));
    if (status === 401 && hadAuthToken) {
      useAuthStore.getState().clear();
      if (typeof window !== 'undefined') {
        const path = window.location.pathname;
        if (
          !path.startsWith('/register') &&
          !path.startsWith('/forgot-password') &&
          !path.startsWith('/impersonate') &&
          !(path === '/' && new URLSearchParams(window.location.search).get('auth') === 'login')
        ) {
          const next = path + window.location.search;
          const params = new URLSearchParams();
          params.set('auth', 'login');
          if (path !== '/') params.set('from', next);
          window.location.replace(`/?${params.toString()}`);
        }
      }
    }
    if (res?.data !== undefined) {
      try {
        unwrapBody(status, res.data);
      } catch (e) {
        if (e instanceof ApiError) return Promise.reject(e);
      }
      const msg = normalizeMessage(
        typeof res.data === 'object' && res.data !== null && 'message' in res.data
          ? (res.data as { message: unknown }).message
          : res.data,
      );
      return Promise.reject(new ApiError(msg, status));
    }
    return Promise.reject(new ApiError(error.message || tr('http.networkError'), status));
  },
);
