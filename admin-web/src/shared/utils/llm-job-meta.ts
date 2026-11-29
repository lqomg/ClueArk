import i18n from '@/i18n';

export type LlmJobCallMeta = {
  task: string;
  providerSlug: string;
  providerLabel?: string;
  model: string;
  callLogId: string;
  latencyMs: number;
  ok: boolean;
};

const LLM_JOB_TYPES = new Set(['localize_developments']);

export function isLlmJobType(type: string): boolean {
  return LLM_JOB_TYPES.has(type);
}

export function extractLlmCalls(summary: unknown): LlmJobCallMeta[] {
  if (!summary || typeof summary !== 'object') return [];
  const raw = (summary as Record<string, unknown>).llmCalls;
  if (!Array.isArray(raw)) return [];
  const out: LlmJobCallMeta[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const task = typeof row.task === 'string' ? row.task.trim() : '';
    const providerSlug = typeof row.providerSlug === 'string' ? row.providerSlug.trim() : '';
    const model = typeof row.model === 'string' ? row.model.trim() : '';
    const callLogId = typeof row.callLogId === 'string' ? row.callLogId.trim() : '';
    const latencyMs = typeof row.latencyMs === 'number' ? row.latencyMs : 0;
    const ok = row.ok === true;
    if (!task || !providerSlug || !model || !callLogId) continue;
    const providerLabel =
      typeof row.providerLabel === 'string' && row.providerLabel.trim()
        ? row.providerLabel.trim()
        : providerSlug;
    out.push({ task, providerSlug, providerLabel, model, callLogId, latencyMs, ok });
  }
  return out;
}

function taskLabel(task: string): string {
  return i18n.t(`llmCall.task.${task}`, { defaultValue: task });
}

export function formatLlmCallLine(call: LlmJobCallMeta, showTask: boolean): string {
  const provider = call.providerLabel?.trim() || call.providerSlug;
  const statusMark = call.ok ? '' : ' ✗';
  const core = `${provider} · ${call.model}${statusMark}`;
  return showTask ? `${taskLabel(call.task)}: ${core}` : core;
}

export function formatLlmCallsSummary(calls: LlmJobCallMeta[], multiLine = false): string {
  if (!calls.length) return '';
  const showTask = calls.length > 1;
  const lines = calls.map((c) => formatLlmCallLine(c, showTask));
  return multiLine ? lines.join('\n') : lines.join('; ');
}
