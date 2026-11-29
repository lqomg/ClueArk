import {
  prefixQueryText,
  resolveDashScopeNativeEmbeddingUrl,
} from './feed-sim-embedding.service';

describe('FeedSimEmbedding helpers', () => {
  describe('resolveDashScopeNativeEmbeddingUrl', () => {
    it('maps compatible-mode URL to native embedding endpoint', () => {
      expect(
        resolveDashScopeNativeEmbeddingUrl(
          'https://dashscope.aliyuncs.com/compatible-mode/v1',
        ),
      ).toBe(
        'https://dashscope.aliyuncs.com/api/v1/services/embeddings/text-embedding/text-embedding',
      );
    });

    it('maps intl endpoint', () => {
      expect(
        resolveDashScopeNativeEmbeddingUrl(
          'https://dashscope-intl.aliyuncs.com/compatible-mode/v1/',
        ),
      ).toBe(
        'https://dashscope-intl.aliyuncs.com/api/v1/services/embeddings/text-embedding/text-embedding',
      );
    });

    it('returns null for OpenAI', () => {
      expect(resolveDashScopeNativeEmbeddingUrl('https://api.openai.com/v1')).toBeNull();
    });
  });

  describe('prefixQueryText', () => {
    it('adds Instruct and Query lines', () => {
      expect(prefixQueryText('AI launches', 'Retrieve news')).toBe(
        'Instruct: Retrieve news\nQuery: AI launches',
      );
    });

    it('adds Query only without instruct', () => {
      expect(prefixQueryText('AI launches')).toBe('Query: AI launches');
    });
  });
});
