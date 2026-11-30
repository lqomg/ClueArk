/** Per-call LLM metadata in job resultSummary.llmCalls */
export type LlmJobCallMeta = {
  task: string;
  providerSlug: string;
  providerLabel?: string;
  model: string;
  callLogId: string;
  latencyMs: number;
  ok: boolean;
};

export function buildLlmJobCallMeta(input: {
  task: string;
  providerSlug: string;
  model: string;
  callLogId: string;
  latencyMs: number;
  ok: boolean;
  providerLabel?: string;
}): LlmJobCallMeta {
  return {
    task: input.task,
    providerSlug: input.providerSlug,
    model: input.model,
    callLogId: input.callLogId,
    latencyMs: input.latencyMs,
    ok: input.ok,
    ...(input.providerLabel ? { providerLabel: input.providerLabel } : {}),
  };
}

export function extractLlmCallsFromSummary(
  summary: Record<string, unknown> | null | undefined,
): LlmJobCallMeta[] {
  if (!summary || typeof summary !== 'object') return [];
  const raw = summary.llmCalls;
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
        : undefined;
    out.push({
      task,
      providerSlug,
      model,
      callLogId,
      latencyMs,
      ok,
      ...(providerLabel ? { providerLabel } : {}),
    });
  }
  return out;
}

export function enrichResultSummaryLlmLabels(
  summary: Record<string, unknown> | null,
  labelBySlug: Map<string, string>,
): Record<string, unknown> | null {
  if (!summary) return null;
  const calls = extractLlmCallsFromSummary(summary);
  if (!calls.length) return summary;
  const enriched = calls.map((c) => ({
    ...c,
    providerLabel: c.providerLabel ?? labelBySlug.get(c.providerSlug) ?? c.providerSlug,
  }));
  return { ...summary, llmCalls: enriched };
}
