import OpenAI from 'openai';
import {
  buildThinkingRequestFields,
  isDeepSeekJsonSchemaUnsupported,
  isThinkingActuallyEnabled,
  resolveThinkingMaxTokens,
} from './llm-disable-thinking.util';
import type { LlmResponseJsonSchema } from './llm-json-schema.types';

/** Default chat completion timeout; avoids hung workers blocking Bull slots */
export const DEFAULT_LLM_CHAT_TIMEOUT_MS = 180_000;

export type OpenAiChatCallOptions = {
  baseUrl: string;
  apiKey: string;
  model: string;
  system: string;
  user: string;
  temperature: number;
  /** Fall back to json_object when provider lacks JSON Schema */
  supportsJsonObject: boolean;
  /** Default true; structured output when true and jsonSchema provided */
  supportsJsonSchema?: boolean;
  jsonSchema?: LlmResponseJsonSchema;
  maxTokens?: number | null;
  /** Disable thinking; default true. GLM-5.3 cannot disable—low reasoning effort + higher max_tokens */
  disableThinking?: boolean;
  /** HTTP timeout (ms); default DEFAULT_LLM_CHAT_TIMEOUT_MS */
  timeoutMs?: number;
};

export type OpenAiChatRawResult = {
  rawText: string;
};

export type OpenAiChatMessageLike = {
  content?: unknown;
  refusal?: unknown;
  reasoning_content?: unknown;
  reasoning?: unknown;
};

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  return value.trim() ? value : null;
}

function looksLikeJson(text: string): boolean {
  const t = text.trim();
  return t.startsWith('{') || t.startsWith('[');
}

/** Prefer content; fall back to reasoning only when it looks like JSON—avoid using chain-of-thought as the answer. */
export function extractOpenAiChatMessageText(message: OpenAiChatMessageLike | null | undefined): string {
  if (!message) return '';
  const content = asNonEmptyString(message.content);
  if (content) return content;
  const reasoning =
    asNonEmptyString(message.reasoning_content) ?? asNonEmptyString(message.reasoning);
  if (reasoning && looksLikeJson(reasoning)) return reasoning;
  return '';
}

function emptyContentError(message: OpenAiChatMessageLike | null | undefined, finishReason?: string | null): Error {
  const refusal = asNonEmptyString(message?.refusal);
  if (refusal) return new Error(`LLM 拒绝输出: ${refusal.slice(0, 200)}`);
  if (finishReason === 'length') {
    return new Error('LLM 返回空内容（输出在思考阶段被 max_tokens 截断）');
  }
  return new Error('LLM 返回空内容');
}

export function shouldUseJsonSchemaResponseFormat(opts: {
  baseUrl?: string;
  model?: string;
  supportsJsonSchema?: boolean;
  jsonSchema?: unknown;
}): boolean {
  if (!opts.jsonSchema || opts.supportsJsonSchema === false) return false;
  if (isDeepSeekJsonSchemaUnsupported(opts.model, opts.baseUrl)) return false;
  return true;
}

export function buildResponseFormat(
  opts: OpenAiChatCallOptions,
): OpenAI.Chat.ChatCompletionCreateParamsNonStreaming['response_format'] | undefined {
  if (shouldUseJsonSchemaResponseFormat(opts)) {
    return {
      type: 'json_schema',
      json_schema: {
        name: opts.jsonSchema!.name,
        strict: opts.jsonSchema!.strict !== false,
        schema: opts.jsonSchema!.schema,
      },
    };
  }

  if (opts.supportsJsonObject) {
    return { type: 'json_object' };
  }
  return undefined;
}

export async function completeOpenAiCompatibleChatRaw(
  opts: OpenAiChatCallOptions,
): Promise<OpenAiChatRawResult> {
  const timeoutMs =
    typeof opts.timeoutMs === 'number' && Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0
      ? Math.floor(opts.timeoutMs)
      : DEFAULT_LLM_CHAT_TIMEOUT_MS;
  const client = new OpenAI({
    baseURL: opts.baseUrl,
    apiKey: opts.apiKey,
    timeout: timeoutMs,
    maxRetries: 0,
  });
  const thinkingEnabled = opts.disableThinking === false;
  const thinkingActuallyOn = isThinkingActuallyEnabled(thinkingEnabled, opts.model);
  const maxTokens = resolveThinkingMaxTokens(opts.maxTokens ?? null, thinkingActuallyOn);
  const responseFormat = buildResponseFormat(opts);
  const body = {
    model: opts.model,
    temperature: opts.temperature,
    messages: [
      { role: 'system', content: opts.system },
      { role: 'user', content: opts.user },
    ],
    ...(responseFormat ? { response_format: responseFormat } : {}),
    ...(maxTokens != null && maxTokens > 0 ? { max_tokens: maxTokens } : {}),
    ...buildThinkingRequestFields(thinkingEnabled, { model: opts.model, baseUrl: opts.baseUrl }),
  } as OpenAI.Chat.ChatCompletionCreateParamsNonStreaming;

  const res = await client.chat.completions.create(body, { timeout: timeoutMs });
  const choice = res.choices[0];
  const message = choice?.message as OpenAiChatMessageLike | undefined;
  const text = extractOpenAiChatMessageText(message);
  if (!text) throw emptyContentError(message, choice?.finish_reason);
  return { rawText: text };
}
