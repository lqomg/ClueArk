import i18n from '@/i18n';

/** Aligns with backend LLM_TASK_KINDS */
export const LLM_CALL_LOG_TASKS = [
  'feedItemTranslation',
  'socialSourceProfile',
  'attachDevelopment',
  'developmentDelta',
  'authorDevelopment',
  'heng',
  'webListSelectors',
] as const;

export function llmCallTaskLabel(task: string): string {
  return i18n.t(`llmCall.task.${task}`, { defaultValue: task });
}

export function llmCallTaskValueEnum(): Record<string, { text: string }> {
  return Object.fromEntries(
    LLM_CALL_LOG_TASKS.map((task) => [task, { text: llmCallTaskLabel(task) }]),
  );
}

export function llmCallStatusLabel(status: string): string {
  return i18n.t(`llmCall.status.${status}`, { defaultValue: status });
}

export function llmCallContextLabel(ctx: string): string {
  return i18n.t(`llmCall.context.${ctx}`, { defaultValue: ctx });
}

export function llmCallStatusValueEnum(): Record<string, { text: string }> {
  return Object.fromEntries(
    ['succeeded', 'failed', 'json_invalid', 'validation_failed'].map((value) => [
      value,
      { text: llmCallStatusLabel(value) },
    ]),
  );
}

export function llmCallContextValueEnum(): Record<string, { text: string }> {
  return Object.fromEntries(
    ['job', 'api', 'internal'].map((value) => [value, { text: llmCallContextLabel(value) }]),
  );
}

export const llmCallStatusColor: Record<string, string> = {
  succeeded: 'success',
  failed: 'error',
  json_invalid: 'warning',
  validation_failed: 'orange',
};
