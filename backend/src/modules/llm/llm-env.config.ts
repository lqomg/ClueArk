import {
  normalizeLlmTaskThinking,
  type LlmTaskKind,
  type LlmTaskThinking,
  LLM_TASK_KINDS,
} from './llm-task.types';

/** Primary provider fixed slug (OpenAI-compatible Chat) */
export const LLM_PRIMARY_SLUG = 'primary';
/** Optional fallback provider */
export const LLM_FALLBACK_SLUG = 'fallback';

export type EnvLlmProvider = {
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

/** Task routing: shared primary→fallback credential chain; per-task model/thinking overrides */
export type EnvLlmTaskRoute = {
  thinking: LlmTaskThinking;
  /** When set, overrides provider defaultModel */
  model: string | null;
};

export type HengRuntimeConfig = {
  maxTurns: number;
  webSearch: {
    enabled: boolean;
    endpoint: string;
    apiKey: string;
    method: 'GET' | 'POST';
    maxResults: number;
  };
  webFetch: {
    enabled: boolean;
    endpoint: string;
    apiKey: string;
  };
};

export type TwidataRuntimeConfig = {
  baseUrl: string;
  apiKey: string;
};

export type TweetApiRuntimeConfig = {
  baseUrl: string;
  apiKey: string;
};

/** X crawl vendor: mainland-friendly Twidata vs overseas TweetAPI. Truth Social stays on Twidata. */
export type SocialUpstreamVendor = 'twidata' | 'tweetapi';


type EnvSource = NodeJS.ProcessEnv | Record<string, string | undefined>;

function readRaw(env: EnvSource, key: string): string {
  const v = env[key];
  return typeof v === 'string' ? v.trim() : '';
}

function envBool(env: EnvSource, key: string, fallback: boolean): boolean {
  const raw = readRaw(env, key).toLowerCase();
  if (!raw) return fallback;
  if (raw === '1' || raw === 'true' || raw === 'yes' || raw === 'on') return true;
  if (raw === '0' || raw === 'false' || raw === 'no' || raw === 'off') return false;
  return fallback;
}

function envInt(
  env: EnvSource,
  key: string,
  fallback: number | null,
  min: number,
  max: number,
): number | null {
  const raw = readRaw(env, key);
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

function envFloat(env: EnvSource, key: string, fallback: number, min: number, max: number): number {
  const raw = readRaw(env, key);
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** camelCase job name → LLM_TASK_FEED_ITEM_TRANSLATION */
function taskEnvPrefix(task: LlmTaskKind): string {
  const snake = task
    .replace(/([A-Z])/g, '_$1')
    .replace(/__/g, '_')
    .toUpperCase();
  return `LLM_TASK_${snake}`;
}

function buildProvider(
  env: EnvSource,
  slug: string,
  label: string,
  prefix: 'LLM' | 'LLM_FALLBACK',
): EnvLlmProvider | null {
  const baseUrl = readRaw(env, `${prefix}_BASE_URL`).replace(/\/+$/, '');
  const apiKey = readRaw(env, `${prefix}_API_KEY`);
  const defaultModel = readRaw(env, `${prefix}_MODEL`);
  if (!baseUrl || !apiKey || !defaultModel) return null;

  return {
    slug,
    label,
    baseUrl,
    defaultModel,
    apiKey,
    rpmLimit: envInt(env, `${prefix}_RPM_LIMIT`, null, 1, 10_000),
    supportsJsonObject: envBool(env, `${prefix}_SUPPORTS_JSON_OBJECT`, true),
    supportsJsonSchema: envBool(env, `${prefix}_SUPPORTS_JSON_SCHEMA`, false),
    temperature: envFloat(env, `${prefix}_TEMPERATURE`, 0.2, 0, 2),
    maxTokens: envInt(env, `${prefix}_MAX_TOKENS`, null, 1, 200_000),
  };
}

/** Load usable Chat providers from env (LLM available only if primary set; fallback optional) */
export function loadEnvLlmProviders(env: EnvSource = process.env): EnvLlmProvider[] {
  const out: EnvLlmProvider[] = [];
  const primary = buildProvider(env, LLM_PRIMARY_SLUG, 'Primary', 'LLM');
  if (primary) out.push(primary);
  const fallback = buildProvider(env, LLM_FALLBACK_SLUG, 'Fallback', 'LLM_FALLBACK');
  if (fallback) out.push(fallback);
  return out;
}

export function loadEnvLlmProviderMap(
  env: EnvSource = process.env,
): Map<string, EnvLlmProvider> {
  const map = new Map<string, EnvLlmProvider>();
  for (const p of loadEnvLlmProviders(env)) {
    map.set(p.slug, p);
  }
  return map;
}

/** Tasks always use primary → fallback (configured providers only) */
export function resolveEnvProviderSlugsForTask(env: EnvSource = process.env): string[] {
  const map = loadEnvLlmProviderMap(env);
  const slugs: string[] = [];
  if (map.has(LLM_PRIMARY_SLUG)) slugs.push(LLM_PRIMARY_SLUG);
  if (map.has(LLM_FALLBACK_SLUG)) slugs.push(LLM_FALLBACK_SLUG);
  return slugs;
}

export function getEnvLlmTaskRoute(
  task: LlmTaskKind,
  env: EnvSource = process.env,
): EnvLlmTaskRoute {
  const prefix = taskEnvPrefix(task);
  const modelRaw = readRaw(env, `${prefix}_MODEL`);
  return {
    thinking: normalizeLlmTaskThinking(readRaw(env, `${prefix}_THINKING`) || 'off'),
    model: modelRaw || null,
  };
}

export function getAllEnvLlmTaskRoutes(
  env: EnvSource = process.env,
): Record<LlmTaskKind, EnvLlmTaskRoute> {
  return Object.fromEntries(
    LLM_TASK_KINDS.map((task) => [task, getEnvLlmTaskRoute(task, env)]),
  ) as Record<LlmTaskKind, EnvLlmTaskRoute>;
}

export function loadHengRuntimeConfig(env: EnvSource = process.env): HengRuntimeConfig {
  const maxTurns = envInt(env, 'HENG_MAX_TURNS', 24, 4, 60) ?? 24;
  const methodRaw = readRaw(env, 'HENG_WEB_SEARCH_METHOD').toUpperCase();
  return {
    maxTurns,
    webSearch: {
      enabled: envBool(env, 'HENG_WEB_SEARCH_ENABLED', false),
      endpoint: readRaw(env, 'HENG_WEB_SEARCH_ENDPOINT').slice(0, 500),
      apiKey: readRaw(env, 'HENG_WEB_SEARCH_API_KEY').slice(0, 500),
      method: methodRaw === 'GET' ? 'GET' : 'POST',
      maxResults: envInt(env, 'HENG_WEB_SEARCH_MAX_RESULTS', 5, 1, 20) ?? 5,
    },
    webFetch: {
      enabled: envBool(env, 'HENG_WEB_FETCH_ENABLED', false),
      endpoint: readRaw(env, 'HENG_WEB_FETCH_ENDPOINT').slice(0, 500),
      apiKey: readRaw(env, 'HENG_WEB_FETCH_API_KEY').slice(0, 500),
    },
  };
}

export function loadTwidataRuntimeConfig(env: EnvSource = process.env): TwidataRuntimeConfig {
  const base =
    readRaw(env, 'TWIDATA_BASE_URL').replace(/\/+$/, '') || 'https://twidata.wvovw.com';
  return {
    baseUrl: base.slice(0, 500),
    apiKey: readRaw(env, 'TWIDATA_API_KEY').slice(0, 500),
  };
}

export function loadTweetApiRuntimeConfig(env: EnvSource = process.env): TweetApiRuntimeConfig {
  const base =
    readRaw(env, 'TWEETAPI_BASE_URL').replace(/\/+$/, '') || 'https://api.tweetapi.com';
  return {
    baseUrl: base.slice(0, 500),
    apiKey: readRaw(env, 'TWEETAPI_API_KEY').slice(0, 500),
  };
}

/**
 * Explicit vendor for X ingest. Default twidata (CN-friendly).
 * Use tweetapi when the worker runs outside mainland China / Twidata is unreachable.
 */
export function loadSocialUpstreamVendor(env: EnvSource = process.env): SocialUpstreamVendor {
  const raw = readRaw(env, 'SOCIAL_UPSTREAM_VENDOR').toLowerCase();
  if (raw === 'tweetapi' || raw === 'tweet-api' || raw === 'tweet_api') return 'tweetapi';
  return 'twidata';
}
