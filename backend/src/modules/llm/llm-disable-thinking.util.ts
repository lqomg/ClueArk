/**
 * 开思考时若供应商未设或设得过小，抬到此下限，避免 reasoning 占满输出。
 * DeepSeek Flash/Pro 官方 max 很大，但 reasoning 与最终答案共用 max_tokens；
 * 4096 对长 JSON（如 90 天基线聚类）极易在思考阶段被截断成空 content。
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

/** Chat Completions 上 DeepSeek 只认 json_object，json_schema 会 400。 */
export function isDeepSeekJsonSchemaUnsupported(
  model: string | undefined,
  baseUrl?: string,
): boolean {
  if (isDeepSeekOfficialHost(baseUrl)) return true;
  return normalizeModelId(model).startsWith('deepseek-');
}

/** TokenHub / 智谱 GLM、DeepSeek（含 flash/pro/v4）走 thinking；其余 OpenAI 兼容网关走 Qwen 开关。 */
export function inferLlmThinkingDialect(
  model: string | undefined,
  baseUrl?: string,
): LlmThinkingDialect {
  const m = normalizeModelId(model);
  if (m.startsWith('glm-') || m.startsWith('glm_') || m.startsWith('glm.')) return 'glm';
  // deepseek-flash / deepseek-v4-* / deepseek-ai/deepseek-v4-flash 等
  if (m.startsWith('deepseek') || m.includes('/deepseek')) return 'deepseek';
  if (isDeepSeekOfficialHost(baseUrl)) return 'deepseek';
  return 'qwen';
}

/** GLM-5.3 默认思考且不支持 thinking.type=disabled。 */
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
 * OpenAI 兼容网关的思考开关。
 * Qwen / vLLM / DashScope：enable_thinking + chat_template_kwargs。
 * GLM：TokenHub `thinking`；5.3 不可关闭，关思考请求改为 reasoning_effort=low。
 * DeepSeek V4：官方/TokenHub 同样用 `thinking`，默认可关。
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
 * OpenAI 兼容网关（Qwen / vLLM / LM Studio / DashScope 等）上关闭思考模式，
 * 避免 reasoning 占满 max_tokens 导致 JSON 结构化输出不完整。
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
