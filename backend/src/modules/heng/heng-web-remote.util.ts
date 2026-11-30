/** Heng web Search/Fetch (env HENG_WEB_*); decoupled from Chat LLM credentials. */

export type HengWebSearchConfig = {
  enabled: boolean;
  endpoint: string;
  apiKey: string;
  method: 'GET' | 'POST';
  maxResults: number;
};

export type HengWebFetchConfig = {
  enabled: boolean;
  endpoint: string;
  apiKey: string;
};

export type HengWebSearchHit = {
  title: string;
  url: string;
  snippet: string;
};

export type HengWebFetchResult = {
  ok: true;
  title: string;
  text: string;
} | {
  ok: false;
  error: string;
  text: string;
};

export function isDeepSeekSearchEndpoint(endpoint: string): boolean {
  const u = endpoint.trim().toLowerCase();
  return u.includes('/tools/search');
}

export function isDeepSeekFetchEndpoint(endpoint: string): boolean {
  const u = endpoint.trim().toLowerCase();
  return u.includes('/tools/fetch');
}

function bearerHeaders(apiKey: string, jsonBody: boolean): Record<string, string> {
  return {
    Authorization: `Bearer ${apiKey}`,
    Accept: 'application/json',
    ...(jsonBody ? { 'Content-Type': 'application/json' } : {}),
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function mapSearchHits(raw: unknown[], max: number): HengWebSearchHit[] {
  return raw.slice(0, max).map((row) => {
    const r = asRecord(row) ?? {};
    return {
      title: String(r.title ?? r.name ?? '').slice(0, 200),
      url: String(r.url ?? r.link ?? '').slice(0, 2048),
      snippet: String(
        r.summary ?? r.content ?? r.snippet ?? r.description ?? '',
      ).slice(0, 800),
    };
  });
}

/** DeepSeek Search：POST /v1/tools/search */
async function searchDeepSeek(
  cfg: HengWebSearchConfig,
  query: string,
): Promise<{ ok: true; results: HengWebSearchHit[] } | { ok: false; error: string; results: [] }> {
  const count = Math.min(50, Math.max(1, cfg.maxResults || 5));
  try {
    const res = await fetch(cfg.endpoint.trim(), {
      method: 'POST',
      headers: bearerHeaders(cfg.apiKey, true),
      body: JSON.stringify({
        query,
        count,
        need_content: false,
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      return { ok: false, error: `web_search_http_${res.status}`, results: [] };
    }
    const json = (await res.json()) as Record<string, unknown>;
    const raw = Array.isArray(json.results) ? json.results : [];
    return { ok: true, results: mapSearchHits(raw, count) };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { ok: false, error: msg.slice(0, 200), results: [] };
  }
}

/** Generic Search (KeeEnable, etc.): GET q/max_results or POST { query, max_results } */
async function searchGeneric(
  cfg: HengWebSearchConfig,
  query: string,
): Promise<{ ok: true; results: HengWebSearchHit[] } | { ok: false; error: string; results: [] }> {
  const max = Math.min(20, Math.max(1, cfg.maxResults || 5));
  try {
    const url = new URL(cfg.endpoint.trim());
    if (cfg.method !== 'POST') {
      url.searchParams.set('q', query);
      url.searchParams.set('max_results', String(max));
    }
    const res = await fetch(url.toString(), {
      method: cfg.method === 'POST' ? 'POST' : 'GET',
      headers: bearerHeaders(cfg.apiKey, cfg.method === 'POST'),
      body:
        cfg.method === 'POST'
          ? JSON.stringify({ query, max_results: max })
          : undefined,
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      return { ok: false, error: `web_search_http_${res.status}`, results: [] };
    }
    const json = (await res.json()) as Record<string, unknown>;
    const raw = Array.isArray(json.results)
      ? json.results
      : Array.isArray(json.data)
        ? json.data
        : [];
    return { ok: true, results: mapSearchHits(raw, max) };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { ok: false, error: msg.slice(0, 200), results: [] };
  }
}

export async function runHengWebSearch(
  cfg: HengWebSearchConfig,
  query: string,
): Promise<{ ok: true; results: HengWebSearchHit[] } | { ok: false; error: string; results: [] }> {
  if (!cfg.enabled || !cfg.endpoint.trim() || !cfg.apiKey.trim()) {
    return { ok: false, error: 'web_search_not_configured', results: [] };
  }
  if (isDeepSeekSearchEndpoint(cfg.endpoint)) {
    return searchDeepSeek(cfg, query);
  }
  return searchGeneric(cfg, query);
}

/** DeepSeek Fetch：POST /v1/tools/fetch → Markdown */
async function fetchDeepSeek(
  cfg: HengWebFetchConfig,
  pageUrl: string,
): Promise<HengWebFetchResult> {
  try {
    const res = await fetch(cfg.endpoint.trim(), {
      method: 'POST',
      headers: bearerHeaders(cfg.apiKey, true),
      body: JSON.stringify({ url: pageUrl }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) {
      return { ok: false, error: `web_fetch_http_${res.status}`, text: '' };
    }
    const json = (await res.json()) as Record<string, unknown>;
    const title = String(json.title ?? '').slice(0, 300);
    const text = String(json.content ?? json.text ?? json.markdown ?? '')
      .trim()
      .slice(0, 6000);
    if (!text) {
      return { ok: false, error: 'web_fetch_empty', text: '' };
    }
    return { ok: true, title, text };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { ok: false, error: msg.slice(0, 200), text: '' };
  }
}

/** Generic Fetch API: POST { url }; body in content/text/markdown */
async function fetchGenericApi(
  cfg: HengWebFetchConfig,
  pageUrl: string,
): Promise<HengWebFetchResult> {
  try {
    const res = await fetch(cfg.endpoint.trim(), {
      method: 'POST',
      headers: bearerHeaders(cfg.apiKey, true),
      body: JSON.stringify({ url: pageUrl }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) {
      return { ok: false, error: `web_fetch_http_${res.status}`, text: '' };
    }
    const json = (await res.json()) as Record<string, unknown>;
    const title = String(json.title ?? '').slice(0, 300);
    const text = String(json.content ?? json.text ?? json.markdown ?? '')
      .trim()
      .slice(0, 6000);
    if (!text) {
      return { ok: false, error: 'web_fetch_empty', text: '' };
    }
    return { ok: true, title, text };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { ok: false, error: msg.slice(0, 200), text: '' };
  }
}

/** In-process fetch (weak fallback; unreliable on anti-bot/JS sites) */
export async function fetchPageDirect(pageUrl: string): Promise<HengWebFetchResult> {
  try {
    const res = await fetch(pageUrl, {
      headers: { 'User-Agent': 'ClueArk-Heng/1.0' },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return { ok: false, error: `http_${res.status}`, text: '' };
    const html = await res.text();
    const text = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 6000);
    return { ok: true, title: '', text };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { ok: false, error: msg.slice(0, 200), text: '' };
  }
}

/**
 * Fetch: remote vendor when enabled with endpoint/key; otherwise in-process fetch.
 * DeepSeek paths auto-detect `/tools/fetch` from URL.
 */
export async function runHengWebFetch(
  cfg: HengWebFetchConfig,
  pageUrl: string,
): Promise<HengWebFetchResult> {
  const ready = cfg.enabled && cfg.endpoint.trim() && cfg.apiKey.trim();
  if (!ready) {
    return fetchPageDirect(pageUrl);
  }
  if (isDeepSeekFetchEndpoint(cfg.endpoint)) {
    return fetchDeepSeek(cfg, pageUrl);
  }
  return fetchGenericApi(cfg, pageUrl);
}
