/** In-app Chat LLM task kinds (route key; providers/routes from env) */
export const LLM_TASK_KINDS = [
  'feedItemTranslation',
  'socialSourceProfile',
  'attachDevelopment',
  'developmentDelta',
  'authorDevelopment',
  'heng',
  'webListSelectors',
] as const;

export type LlmTaskKind = (typeof LLM_TASK_KINDS)[number];

export const LLM_TASK_THINKING_MODES = ['off', 'on'] as const;
export type LlmTaskThinking = (typeof LLM_TASK_THINKING_MODES)[number];

export function normalizeLlmTaskThinking(raw: unknown): LlmTaskThinking {
  if (raw === 'on' || raw === true || raw === 1 || raw === 'true') return 'on';
  return 'off';
}

export function isLlmTaskThinkingOn(route: { thinking?: unknown } | null | undefined): boolean {
  return normalizeLlmTaskThinking(route?.thinking) === 'on';
}
