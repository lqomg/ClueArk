import {
  LLM_FALLBACK_SLUG,
  LLM_PRIMARY_SLUG,
  getEnvLlmTaskRoute,
  loadEnvLlmProviders,
  loadHengRuntimeConfig,
  loadSocialUpstreamVendor,
  loadTweetApiRuntimeConfig,
  loadTwidataRuntimeConfig,
  resolveEnvProviderSlugsForTask,
} from './llm-env.config';

describe('llm-env.config', () => {
  it('loads primary provider when base/url/key/model present', () => {
    const providers = loadEnvLlmProviders({
      LLM_BASE_URL: 'https://api.example.com/v1/',
      LLM_API_KEY: 'sk-test',
      LLM_MODEL: 'demo-model',
      LLM_TEMPERATURE: '0.5',
      LLM_SUPPORTS_JSON_SCHEMA: 'true',
    });
    expect(providers).toHaveLength(1);
    expect(providers[0]).toMatchObject({
      slug: LLM_PRIMARY_SLUG,
      baseUrl: 'https://api.example.com/v1',
      apiKey: 'sk-test',
      defaultModel: 'demo-model',
      temperature: 0.5,
      supportsJsonSchema: true,
    });
  });

  it('includes fallback when configured', () => {
    const slugs = resolveEnvProviderSlugsForTask({
      LLM_BASE_URL: 'https://a.example/v1',
      LLM_API_KEY: 'a',
      LLM_MODEL: 'm1',
      LLM_FALLBACK_BASE_URL: 'https://b.example/v1',
      LLM_FALLBACK_API_KEY: 'b',
      LLM_FALLBACK_MODEL: 'm2',
    });
    expect(slugs).toEqual([LLM_PRIMARY_SLUG, LLM_FALLBACK_SLUG]);
  });

  it('reads per-task model and thinking', () => {
    const route = getEnvLlmTaskRoute('heng', {
      LLM_TASK_HENG_MODEL: 'reasoner',
      LLM_TASK_HENG_THINKING: 'on',
    });
    expect(route).toEqual({ model: 'reasoner', thinking: 'on' });
  });

  it('loads heng / twidata / tweetapi runtime from env', () => {
    expect(
      loadHengRuntimeConfig({
        HENG_MAX_TURNS: '30',
        HENG_WEB_SEARCH_ENABLED: 'true',
        HENG_WEB_SEARCH_ENDPOINT: 'https://search.example/q',
        HENG_WEB_SEARCH_API_KEY: 'k',
      }).webSearch.enabled,
    ).toBe(true);
    expect(
      loadTwidataRuntimeConfig({
        TWIDATA_API_KEY: 'tw-key',
        TWIDATA_BASE_URL: 'https://tw.example/',
      }),
    ).toEqual({ apiKey: 'tw-key', baseUrl: 'https://tw.example' });
    expect(
      loadTweetApiRuntimeConfig({
        TWEETAPI_API_KEY: 'ta-key',
        TWEETAPI_BASE_URL: 'https://api.tweetapi.com/',
      }),
    ).toEqual({ apiKey: 'ta-key', baseUrl: 'https://api.tweetapi.com' });
    expect(loadSocialUpstreamVendor({})).toBe('twidata');
    expect(loadSocialUpstreamVendor({ SOCIAL_UPSTREAM_VENDOR: 'tweetapi' })).toBe('tweetapi');
  });
});
