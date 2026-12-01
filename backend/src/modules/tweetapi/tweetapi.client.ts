import { Injectable } from '@nestjs/common';
import { loadTweetApiRuntimeConfig } from '../llm/llm-env.config';
import { TweetApiHttpError } from './tweetapi.errors';

@Injectable()
export class TweetApiClient {
  isConfigured(): boolean {
    return Boolean(loadTweetApiRuntimeConfig().apiKey?.trim());
  }

  private config(): { baseUrl: string; apiKey: string } {
    const tw = loadTweetApiRuntimeConfig();
    const apiKey = tw.apiKey?.trim() ?? '';
    if (!apiKey) {
      throw new Error('tweetapi_api_key_missing');
    }
    const baseUrl = (tw.baseUrl?.trim() || 'https://api.tweetapi.com').replace(/\/+$/, '');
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
        'X-API-Key': apiKey,
        Accept: 'application/json',
      },
    });

    const text = await res.text();
    if (!res.ok) {
      throw new TweetApiHttpError(
        `tweetapi_http_${res.status}:${text.slice(0, 200)}`,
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
      throw new TweetApiHttpError('tweetapi_invalid_json', res.status, text.slice(0, 500));
    }
  }
}
