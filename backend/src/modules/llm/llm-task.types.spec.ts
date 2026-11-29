import { isLlmTaskThinkingOn, normalizeLlmTaskThinking } from './llm-task.types';

describe('normalizeLlmTaskThinking', () => {
  it('treats missing and unknown values as off', () => {
    expect(normalizeLlmTaskThinking(undefined)).toBe('off');
    expect(normalizeLlmTaskThinking(null)).toBe('off');
    expect(normalizeLlmTaskThinking('')).toBe('off');
    expect(normalizeLlmTaskThinking('off')).toBe('off');
    expect(normalizeLlmTaskThinking('maybe')).toBe('off');
  });

  it('accepts on and common truthy aliases', () => {
    expect(normalizeLlmTaskThinking('on')).toBe('on');
    expect(normalizeLlmTaskThinking(true)).toBe('on');
    expect(normalizeLlmTaskThinking(1)).toBe('on');
    expect(normalizeLlmTaskThinking('true')).toBe('on');
  });

  it('isLlmTaskThinkingOn reads route.thinking', () => {
    expect(isLlmTaskThinkingOn(undefined)).toBe(false);
    expect(isLlmTaskThinkingOn({ thinking: 'off' })).toBe(false);
    expect(isLlmTaskThinkingOn({ thinking: 'on' })).toBe(true);
  });
});
