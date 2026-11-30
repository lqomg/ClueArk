import {
  buildDisableThinkingFields,
  buildThinkingRequestFields,
  inferLlmThinkingDialect,
  isDeepSeekJsonSchemaUnsupported,
  isGlmThinkingForcedOn,
  isThinkingActuallyEnabled,
  LLM_THINKING_MIN_MAX_TOKENS,
  resolveThinkingMaxTokens,
} from './llm-disable-thinking.util';

describe('thinking request fields', () => {
  it('disable helper stays compatible with enable=false', () => {
    expect(buildDisableThinkingFields()).toEqual(buildThinkingRequestFields(false));
    expect(buildThinkingRequestFields(false)).toEqual({
      chat_template_kwargs: { enable_thinking: false },
      enable_thinking: false,
    });
  });

  it('enable sends explicit true flags', () => {
    expect(buildThinkingRequestFields(true)).toEqual({
      chat_template_kwargs: { enable_thinking: true },
      enable_thinking: true,
    });
  });

  it('does not raise max tokens when thinking is off', () => {
    expect(resolveThinkingMaxTokens(null, false)).toBeNull();
    expect(resolveThinkingMaxTokens(256, false)).toBe(256);
  });

  it('floors max tokens when thinking is on', () => {
    expect(resolveThinkingMaxTokens(null, true)).toBe(LLM_THINKING_MIN_MAX_TOKENS);
    expect(resolveThinkingMaxTokens(256, true)).toBe(LLM_THINKING_MIN_MAX_TOKENS);
    expect(resolveThinkingMaxTokens(65536, true)).toBe(65536);
  });
});

describe('GLM thinking dialect', () => {
  it('infers glm from model id', () => {
    expect(inferLlmThinkingDialect('glm-5.3-flash')).toBe('glm');
    expect(inferLlmThinkingDialect('GLM-5.1')).toBe('glm');
    expect(inferLlmThinkingDialect('deepseek-v4-flash')).toBe('deepseek');
    expect(inferLlmThinkingDialect('deepseek-flash')).toBe('deepseek');
    expect(inferLlmThinkingDialect('deepseek-ai/deepseek-v4-flash')).toBe('deepseek');
    expect(inferLlmThinkingDialect('qwen-plus')).toBe('qwen');
  });

  it('rejects json_schema on DeepSeek official and DeepSeek model ids', () => {
    expect(isDeepSeekJsonSchemaUnsupported('deepseek-v4-flash', 'https://api.deepseek.com')).toBe(true);
    expect(isDeepSeekJsonSchemaUnsupported('deepseek-v4-pro-0813', 'https://tokenhub.tencentmaas.com/v1')).toBe(
      true,
    );
    expect(isDeepSeekJsonSchemaUnsupported('qwen-plus', 'https://dashscope.aliyuncs.com/compatible-mode/v1')).toBe(
      false,
    );
  });

  it('sends DeepSeek thinking fields for V4 and flash', () => {
    expect(buildThinkingRequestFields(false, { model: 'deepseek-v4-flash' })).toEqual({
      thinking: { type: 'disabled' },
    });
    expect(buildThinkingRequestFields(false, { model: 'deepseek-flash' })).toEqual({
      thinking: { type: 'disabled' },
    });
    expect(buildThinkingRequestFields(true, { model: 'deepseek-v4-pro-0813' })).toEqual({
      thinking: { type: 'enabled' },
    });
  });

  it('treats glm-5.3 as forced thinking', () => {
    expect(isGlmThinkingForcedOn('glm-5.3-flash')).toBe(true);
    expect(isGlmThinkingForcedOn('glm-5.1')).toBe(false);
    expect(isThinkingActuallyEnabled(false, 'glm-5.3-flash')).toBe(true);
    expect(isThinkingActuallyEnabled(false, 'glm-5.1')).toBe(false);
  });

  it('sends TokenHub thinking fields for GLM', () => {
    expect(buildThinkingRequestFields(false, { model: 'glm-5.1' })).toEqual({
      thinking: { type: 'disabled' },
    });
    expect(buildThinkingRequestFields(true, { model: 'glm-5.1' })).toEqual({
      thinking: { type: 'enabled' },
    });
  });

  it('does not send disabled for GLM-5.3', () => {
    expect(buildThinkingRequestFields(false, { model: 'glm-5.3-flash' })).toEqual({
      thinking: { type: 'enabled' },
      reasoning_effort: 'low',
    });
    expect(buildThinkingRequestFields(true, { model: 'glm-5.3-flash' })).toEqual({
      thinking: { type: 'enabled' },
      reasoning_effort: 'high',
    });
  });

  it('raises provider-test max tokens when GLM-5.3 cannot disable thinking', () => {
    const thinkingOn = isThinkingActuallyEnabled(false, 'glm-5.3-flash');
    expect(resolveThinkingMaxTokens(64, thinkingOn)).toBe(LLM_THINKING_MIN_MAX_TOKENS);
  });
});
