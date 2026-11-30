import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { resolveEmbeddingDimensions } from '../vector-store/collections.setup';
import {
  EMBEDDING_TEXT_TYPE,
  type EmbedBatchOptions,
  type EmbeddingTextType,
} from './feed-embedding.types';

const DASHSCOPE_BATCH_MAX = 10;
const DASHSCOPE_BATCH_CONCURRENCY = 3;

async function runWithConcurrency<T>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  if (!items.length) return;
  let cursor = 0;
  const workerCount = Math.min(Math.max(1, concurrency), items.length);
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (cursor < items.length) {
        const idx = cursor++;
        await worker(items[idx]!);
      }
    }),
  );
}

type DashScopeEmbeddingRow = {
  embedding?: number[];
  text_index?: number;
};

/**
 * OpenAI-compatible /v1/embeddings and DashScope native text_type / instruct.
 * Title/body embeddings (clustering), monitor query vectors, source profile vectors.
 */
@Injectable()
export class FeedSimEmbeddingService {
  private readonly logger = new Logger(FeedSimEmbeddingService.name);
  private client: OpenAI | null = null;
  private readonly dimensions: number;
  private readonly dimensionsConfigured: boolean;
  private readonly apiKey: string;
  private readonly compatibleBaseUrl: string;
  private readonly dashScopeNativeUrl: string | null;

  constructor(private readonly config: ConfigService) {
    this.apiKey = this.config.get<string>('FEED_EMBEDDING_API_KEY')?.trim() ?? '';
    this.compatibleBaseUrl =
      this.config.get<string>('FEED_EMBEDDING_BASE_URL')?.trim() || 'https://api.openai.com/v1';
    const dimensionsRaw = this.config.get<string>('FEED_EMBEDDING_DIMENSIONS');
    this.dimensionsConfigured = !!dimensionsRaw?.trim();
    this.dimensions = resolveEmbeddingDimensions(dimensionsRaw);
    this.dashScopeNativeUrl = resolveDashScopeNativeEmbeddingUrl(this.compatibleBaseUrl);
    if (this.apiKey) {
      this.client = new OpenAI({
        apiKey: this.apiKey,
        baseURL: this.compatibleBaseUrl,
        timeout: Number(this.config.get('FEED_EMBEDDING_TIMEOUT_MS')) || 60_000,
        maxRetries: Number(this.config.get('FEED_EMBEDDING_MAX_RETRIES')) || 3,
      });
    }
  }

  isEnabled(): boolean {
    return this.client != null && !!this.apiKey;
  }

  private shouldRequestDimensions(model: string): boolean {
    if (this.dimensionsConfigured) return true;
    const m = model.toLowerCase();
    return (
      m.includes('embedding-v4') ||
      m.includes('embedding-v3') ||
      m.includes('embedding-3')
    );
  }

  private modelName(): string {
    return this.config.get<string>('FEED_EMBEDDING_MODEL')?.trim() || 'text-embedding-3-small';
  }

  /**
   * Batch texts → vectors; output order matches input.
   * DashScope: text_type / instruct; other vendors use OpenAI-compatible (English prefix approximates query).
   */
  async embedBatch(texts: string[], options?: EmbedBatchOptions): Promise<number[][]> {
    if (!this.client || !this.apiKey || texts.length === 0) return [];
    const textType: EmbeddingTextType = options?.textType ?? EMBEDDING_TEXT_TYPE.Document;
    const instruct =
      textType === EMBEDDING_TEXT_TYPE.Query && options?.instruct?.trim()
        ? options.instruct.trim()
        : undefined;

    if (this.dashScopeNativeUrl) {
      return this.embedBatchDashScope(texts, textType, instruct);
    }
    return this.embedBatchOpenAiCompatible(texts, textType, instruct);
  }

  private async embedBatchOpenAiCompatible(
    texts: string[],
    textType: EmbeddingTextType,
    instruct: string | undefined,
  ): Promise<number[][]> {
    const model = this.modelName();
    const input =
      textType === EMBEDDING_TEXT_TYPE.Query
        ? texts.map((t) => prefixQueryText(t, instruct))
        : texts;
    const res = await this.client!.embeddings.create({
      model,
      input,
      ...(this.shouldRequestDimensions(model) ? { dimensions: this.dimensions } : {}),
    });
    const sorted = [...res.data].sort((a, b) => a.index - b.index);
    return sorted.map((d) => d.embedding);
  }

  private async embedBatchDashScope(
    texts: string[],
    textType: EmbeddingTextType,
    instruct: string | undefined,
  ): Promise<number[][]> {
    const model = this.modelName();
    const out: number[][] = new Array(texts.length);
    const timeoutMs = Number(this.config.get('FEED_EMBEDDING_TIMEOUT_MS')) || 60_000;
    const offsets: number[] = [];
    for (let offset = 0; offset < texts.length; offset += DASHSCOPE_BATCH_MAX) {
      offsets.push(offset);
    }

    await runWithConcurrency(offsets, DASHSCOPE_BATCH_CONCURRENCY, async (offset) => {
      const chunk = texts.slice(offset, offset + DASHSCOPE_BATCH_MAX);
      const parameters: Record<string, unknown> = {
        text_type: textType,
        output_type: 'dense',
      };
      if (this.shouldRequestDimensions(model)) {
        parameters.dimension = this.dimensions;
      }
      if (instruct) {
        parameters.instruct = instruct;
      }

      const body = {
        model,
        input: { texts: chunk },
        parameters,
      };

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      let res: Response;
      try {
        res = await fetch(this.dashScopeNativeUrl!, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }

      const json = (await res.json()) as {
        code?: string;
        message?: string;
        output?: { embeddings?: DashScopeEmbeddingRow[] };
      };
      if (!res.ok || json.code) {
        const msg = json.message || json.code || `HTTP ${res.status}`;
        this.logger.error(`DashScope embedding failed: ${msg}`);
        throw new Error(`dashscope_embedding_failed: ${msg}`);
      }

      const rows = json.output?.embeddings ?? [];
      for (const row of rows) {
        const localIdx =
          typeof row.text_index === 'number' && Number.isFinite(row.text_index)
            ? row.text_index
            : -1;
        if (localIdx < 0 || localIdx >= chunk.length || !row.embedding?.length) continue;
        out[offset + localIdx] = row.embedding;
      }
    });

    for (let i = 0; i < out.length; i++) {
      if (!out[i]?.length) {
        throw new Error(`dashscope_embedding_incomplete: missing vector at index ${i}`);
      }
    }
    return out;
  }
}

/** Map OpenAI-compatible baseURL to DashScope native embedding URL; null if not DashScope. */
export function resolveDashScopeNativeEmbeddingUrl(compatibleBaseUrl: string): string | null {
  const raw = compatibleBaseUrl.trim().replace(/\/+$/, '');
  if (!raw) return null;
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase();
    if (!host.includes('dashscope') && !host.includes('aliyuncs.com') && !host.includes('maas.aliyuncs')) {
      return null;
    }
    // https://dashscope.aliyuncs.com/compatible-mode/v1
    // → https://dashscope.aliyuncs.com/api/v1/services/embeddings/text-embedding/text-embedding
    const origin = u.origin;
    return `${origin}/api/v1/services/embeddings/text-embedding/text-embedding`;
  } catch {
    return null;
  }
}

/** Non-DashScope: approximate query+instruct via text prefix */
export function prefixQueryText(text: string, instruct?: string): string {
  const body = String(text ?? '').trim();
  if (!body) return body;
  if (instruct?.trim()) {
    return `Instruct: ${instruct.trim()}\nQuery: ${body}`;
  }
  return `Query: ${body}`;
}
