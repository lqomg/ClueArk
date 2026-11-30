import { Injectable } from '@nestjs/common';
import { loadTwidataRuntimeConfig } from '../llm/llm-env.config';
import { TwidataHttpError } from './twidata.errors';

@Injectable()
export class TwidataClient {
  isConfigured(): boolean {
    return Boolean(loadTwidataRuntimeConfig().apiKey?.trim());
  }

  private config(): { baseUrl: string; apiKey: string } {
    const tw = loadTwidataRuntimeConfig();
    const apiKey = tw.apiKey?.trim() ?? '';
    if (!apiKey) {
      throw new Error('twidata_api_key_missing');
    }
    const baseUrl = (tw.baseUrl?.trim() || 'https://twidata.wvovw.com').replace(/\/+$/, '');
    return { baseUrl, apiKey };
  }

  async getJson<T>(
    path: string,
    query?: Record<string, string | number | undefined | null>,
  ): Promise<T> {
    const { baseUrl, apiKey } = this.config();
    const url = new URL(
      path.startsWith('http') ? path : `${baseUrl}${path.startsWith('/') ? '' : '/'}${path}`,
    );
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v == null || v === '') continue;
        url.searchParams.set(k, String(v));
      }
    }

    const res = await fetch(url.toString(), {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
      },
    });

    const text = await res.text();
    if (!res.ok) {
      throw new TwidataHttpError(
        `twidata_http_${res.status}:${text.slice(0, 200)}`,
        res.status,
        text.slice(0, 2000),
      );
    }

    if (!text.trim()) {
      return {} as T;
    }
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new TwidataHttpError('twidata_invalid_json', res.status, text.slice(0, 500));
    }
  }

  async postJson<T>(path: string, body: unknown): Promise<T> {
    const { baseUrl, apiKey } = this.config();
    const url = path.startsWith('http')
      ? path
      : `${baseUrl}${path.startsWith('/') ? '' : '/'}${path}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body ?? {}),
    });
    const text = await res.text();
    if (!res.ok) {
      throw new TwidataHttpError(
        `twidata_http_${res.status}:${text.slice(0, 200)}`,
        res.status,
        text.slice(0, 2000),
      );
    }
    if (!text.trim()) return {} as T;
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new TwidataHttpError('twidata_invalid_json', res.status, text.slice(0, 500));
    }
  }
}
