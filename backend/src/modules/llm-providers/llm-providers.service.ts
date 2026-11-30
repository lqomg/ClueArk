import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import {
  LLM_FALLBACK_SLUG,
  LLM_PRIMARY_SLUG,
  loadEnvLlmProviderMap,
  type EnvLlmProvider,
} from '../llm/llm-env.config';

export type ResolvedLlmProvider = {
  slug: string;
  label: string;
  baseUrl: string;
  defaultModel: string;
  apiKey: string;
  rpmLimit: number | null;
  supportsJsonObject: boolean;
  supportsJsonSchema: boolean;
  temperature: number;
  maxTokens: number | null;
};

function toResolved(p: EnvLlmProvider): ResolvedLlmProvider {
  return { ...p };
}

/** Chat LLM providers: load from env only (primary / fallback). */
@Injectable()
export class LlmProvidersService implements OnModuleInit {
  private readonly logger = new Logger(LlmProvidersService.name);
  private bySlug = new Map<string, ResolvedLlmProvider>();

  onModuleInit(): void {
    this.reloadFromEnv();
  }

  private reloadFromEnv(): void {
    const map = loadEnvLlmProviderMap();
    this.bySlug = new Map([...map.entries()].map(([k, v]) => [k, toResolved(v)]));
    const slugs = [...this.bySlug.keys()];
    if (slugs.length === 0) {
      this.logger.warn(
        'LLM env not configured (need LLM_BASE_URL + LLM_API_KEY + LLM_MODEL); Chat tasks unavailable',
      );
    } else {
      this.logger.log(`LLM providers from env: ${slugs.join(', ')}`);
    }
  }

  async resolveBySlug(slug: string): Promise<ResolvedLlmProvider | null> {
    this.reloadFromEnv();
    const key = slug.trim().toLowerCase();
    return this.bySlug.get(key) ?? null;
  }

  async isProviderEnabledWithKey(slug: string): Promise<boolean> {
    const p = await this.resolveBySlug(slug);
    return Boolean(p?.apiKey && p.baseUrl && p.defaultModel);
  }

  async getLabelsBySlugs(slugs: string[]): Promise<Map<string, string>> {
    this.reloadFromEnv();
    const out = new Map<string, string>();
    for (const raw of slugs) {
      const key = raw.trim().toLowerCase();
      if (!key) continue;
      const p = this.bySlug.get(key);
      if (p) {
        out.set(key, p.label);
      } else if (key === LLM_PRIMARY_SLUG) {
        out.set(key, 'Primary');
      } else if (key === LLM_FALLBACK_SLUG) {
        out.set(key, 'Fallback');
      } else {
        out.set(key, key);
      }
    }
    return out;
  }
}
