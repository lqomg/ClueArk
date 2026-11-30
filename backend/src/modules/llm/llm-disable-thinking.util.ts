/**
 * When thinking is on, raise floor if provider max is low so reasoning does not fill output.
 * DeepSeek Flash/Pro share max_tokens for reasoning and answer;
 * 4096 truncates long JSON (e.g. 90-day baseline clustering) to empty content during thinking.
 */
export const LLM_THINKING_MIN_MAX_TOKENS = 32768;

export type LlmThinkingDialect = 'qwen' | 'glm' | 'deepseek';

export type BuildThinkingRequestOptions = {
  model?: string;
  baseUrl?: string;
  dialect?: LlmThinkingDialect;
};

function normalizeModelId(model: string | undefined): string {
  return (model ?? '').trim().toLowerCase();
}

export function isDeepSeekOfficialHost(baseUrl: string | undefined): boolean {
  const raw = (baseUrl ?? '').trim().toLowerCase();
  if (!raw) return false;
  try {
    const host = new URL(raw.includes('://') ? raw : `https://${raw}`).hostname;
    return host === 'api.deepseek.com' || host.endsWith('.deepseek.com');
  } catch {
    return raw.includes('api.deepseek.com');
  }
}

/** DeepSeek Chat Completions accepts json_object only; json_schema returns 400. */
export function isDeepSeekJsonSchemaUnsupported(
  model: string | undefined,
  baseUrl?: string,
): boolean {
  if (isDeepSeekOfficialHost(baseUrl)) return true;
  return normalizeModelId(model).startsWith('deepseek-');
}

/** TokenHub / Zhipu GLM, DeepSeek (flash/pro/v4) use thinking; other OpenAI-compatible gateways use Qwen switches. */
export function inferLlmThinkingDialect(
  model: string | undefined,
  baseUrl?: string,
): LlmThinkingDialect {
  const m = normalizeModelId(model);
  if (m.startsWith('glm-') || m.startsWith('glm_') || m.startsWith('glm.')) return 'glm';
  // deepseek-flash / deepseek-v4-* / deepseek-ai/deepseek-v4-flash etc.
  if (m.startsWith('deepseek') || m.includes('/deepseek')) return 'deepseek';
  if (isDeepSeekOfficialHost(baseUrl)) return 'deepseek';
  return 'qwen';
}

/** GLM-5.3 thinks by default and does not support thinking.type=disabled. */
export function isGlmThinkingForcedOn(model: string | undefined): boolean {
  return /glm[-_.]?5\.3/.test(normalizeModelId(model));
}

export function isThinkingActuallyEnabled(
  requestedEnabled: boolean,
  model: string | undefined,
): boolean {
  return requestedEnabled || isGlmThinkingForcedOn(model);
}

/**
 * Thinking toggle for OpenAI-compatible gateways.
 * Qwen / vLLM / DashScope: enable_thinking + chat_template_kwargs.
 * GLM: TokenHub `thinking`; 5.3 cannot disable—low reasoning_effort instead.
 * DeepSeek V4: official/TokenHub `thinking`, off by default.
 */
export function buildThinkingRequestFields(
  enabled: boolean,
  options?: BuildThinkingRequestOptions,
): Record<string, unknown> {
  const model = options?.model ?? '';
  const dialect = options?.dialect ?? inferLlmThinkingDialect(model, options?.baseUrl);
  if (dialect === 'glm') {
    if (isGlmThinkingForcedOn(model)) {
      return {
        thinking: { type: 'enabled' },
        reasoning_effort: enabled ? 'high' : 'low',
      };
    }
    return {
      thinking: { type: enabled ? 'enabled' : 'disabled' },
    };
  }
  if (dialect === 'deepseek') {
    return {
      thinking: { type: enabled ? 'enabled' : 'disabled' },
    };
  }
  return {
    chat_template_kwargs: { enable_thinking: enabled },
    enable_thinking: enabled,
  };
}

/**
 * Disable thinking on OpenAI-compatible gateways (Qwen / vLLM / LM Studio / DashScope, etc.)
 * so reasoning does not consume max_tokens and break structured JSON output.
 */
export function buildDisableThinkingFields(): Record<string, unknown> {
  return buildThinkingRequestFields(false);
}

export function resolveThinkingMaxTokens(
  maxTokens: number | null | undefined,
  thinkingEnabled: boolean,
): number | null {
  if (!thinkingEnabled) {
    return maxTokens != null && maxTokens > 0 ? maxTokens : null;
  }
  const current = maxTokens != null && maxTokens > 0 ? maxTokens : 0;
  return Math.max(current, LLM_THINKING_MIN_MAX_TOKENS);
}
