import {
  buildResponseFormat,
  extractOpenAiChatMessageText,
  shouldUseJsonSchemaResponseFormat,
} from './openai-compatible-chat.util';
import type { OpenAiChatCallOptions } from './openai-compatible-chat.util';
import type { LlmResponseJsonSchema } from './llm-json-schema.types';

const pingSchema: LlmResponseJsonSchema = {
  name: 'json_ping',
  strict: true,
  schema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'] },
};

function chatOpts(partial: Partial<OpenAiChatCallOptions>): OpenAiChatCallOptions {
  return {
    baseUrl: 'https://example.com/v1',
    apiKey: 'k',
    model: 'qwen-plus',
    system: 's',
    user: 'u',
    temperature: 0,
    supportsJsonObject: true,
    supportsJsonSchema: true,
    jsonSchema: pingSchema,
    ...partial,
  };
}

describe('extractOpenAiChatMessageText', () => {
  it('prefers content', () => {
    expect(
      extractOpenAiChatMessageText({
        content: '{"ok":true}',
        reasoning_content: 'scratch',
      }),
    ).toBe('{"ok":true}');
  });

  it('falls back to reasoning_content only when it looks like JSON', () => {
    expect(
      extractOpenAiChatMessageText({
        content: '',
        reasoning_content: '{"ok":true}',
      }),
    ).toBe('{"ok":true}');
    expect(
      extractOpenAiChatMessageText({
        content: '',
        reasoning_content: '我们需要回答用户。',
      }),
    ).toBe('');
  });

  it('returns empty when both are blank', () => {
    expect(extractOpenAiChatMessageText({ content: '   ', reasoning_content: '' })).toBe('');
    expect(extractOpenAiChatMessageText(undefined)).toBe('');
  });
});

describe('response_format', () => {
  it('uses json_schema for OpenAI-compatible hosts that advertise it', () => {
    const format = buildResponseFormat(chatOpts({}));
    expect(format?.type).toBe('json_schema');
  });

  it('downgrades DeepSeek official to json_object even if schema is enabled', () => {
    expect(
      shouldUseJsonSchemaResponseFormat({
        baseUrl: 'https://api.deepseek.com',
        model: 'deepseek-v4-flash',
        supportsJsonSchema: true,
        jsonSchema: pingSchema,
      }),
    ).toBe(false);
    expect(
      buildResponseFormat(
        chatOpts({
          baseUrl: 'https://api.deepseek.com',
          model: 'deepseek-v4-flash',
          supportsJsonSchema: true,
        }),
      ),
    ).toEqual({ type: 'json_object' });
  });

  it('downgrades TokenHub DeepSeek models to json_object', () => {
    expect(
      buildResponseFormat(
        chatOpts({
          baseUrl: 'https://tokenhub.tencentmaas.com/v1',
          model: 'deepseek-v4-pro-0813',
          supportsJsonSchema: true,
        }),
      ),
    ).toEqual({ type: 'json_object' });
  });
});
