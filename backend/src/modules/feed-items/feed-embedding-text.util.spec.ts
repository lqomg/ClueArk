import { buildFeedItemEmbeddingText } from './feed-embedding-text.util';

describe('buildFeedItemEmbeddingText', () => {
  it('keeps a Chinese title and its distinct summary', () => {
    expect(
      buildFeedItemEmbeddingText({
        title: 'OpenAI 发布新模型',
        summary: '新模型面向开发者开放 API，并提供更长上下文窗口。',
      }),
    ).toBe('OpenAI 发布新模型\n新模型面向开发者开放 API，并提供更长上下文窗口。');
  });

  it('keeps an English title and its distinct summary', () => {
    expect(
      buildFeedItemEmbeddingText({
        title: 'OpenAI releases a new model',
        summary: 'The model is now available through the developer API.',
      }),
    ).toBe('OpenAI releases a new model\nThe model is now available through the developer API.');
  });

  it('does not duplicate a title repeated in the summary', () => {
    expect(
      buildFeedItemEmbeddingText({
        title: 'A short official post',
        summary: '  A short   official post  ',
      }),
    ).toBe('A short official post');
  });

  it('handles an empty summary for short social posts', () => {
    expect(
      buildFeedItemEmbeddingText({ title: 'Statement from the official account', summary: '' }),
    ).toBe('Statement from the official account');
  });

  it('normalizes whitespace and bounds the assembled text', () => {
    const title = `Title\twith\nspaces`;
    const summary = 'x'.repeat(6000);

    const text = buildFeedItemEmbeddingText({ title, summary });

    expect(text).toMatch(/^Title with spaces\n/);
    expect(text.length).toBeLessThanOrEqual(4608);
  });
});
