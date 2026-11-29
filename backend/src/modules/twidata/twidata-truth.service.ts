import { Injectable } from '@nestjs/common';
import { TwidataClient } from './twidata.client';
import type { TwidataTruthListResponse, TwidataTruthMetaResponse, TwidataTruthPost } from './twidata.types';

@Injectable()
export class TwidataTruthService {
  constructor(private readonly client: TwidataClient) {}

  async fetchTrumpPosts(input: {
    sinceId?: string | null;
    maxItems: number;
  }): Promise<TwidataTruthPost[]> {
    const out: TwidataTruthPost[] = [];
    let cursor: string | undefined;
    const since = (input.sinceId ?? '').trim();
    const pageLimit = Math.max(1, Math.ceil(input.maxItems / 100));

    for (let page = 0; page < pageLimit && out.length < input.maxItems; page++) {
      const limit = Math.min(100, input.maxItems - out.length);
      const data = await this.client.getJson<TwidataTruthListResponse>('/truth/trump/posts', {
        limit,
        cursor,
        since_id: since || undefined,
      });
      const batch = Array.isArray(data.data) ? data.data : [];
      if (!batch.length) break;
      for (const p of batch) {
        out.push(p);
        if (out.length >= input.maxItems) break;
      }
      const next = typeof data.next_cursor === 'string' ? data.next_cursor.trim() : '';
      if (!next || since) break;
      cursor = next;
    }
    return out;
  }

  async meta(): Promise<TwidataTruthMetaResponse> {
    return this.client.getJson<TwidataTruthMetaResponse>('/truth/trump/meta');
  }
}
