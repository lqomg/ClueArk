export const TOPIC_SCOPE_FOCUS_MAX = 12;
export const TOPIC_SCOPE_EXCLUDE_MAX = 12;
export const TOPIC_SCOPE_NOTES_MAX = 1000;

export type MonitorTopicScope = {
  focus: string[];
  exclude: string[];
  notes: string;
};

export const EMPTY_TOPIC_SCOPE: MonitorTopicScope = {
  focus: [],
  exclude: [],
  notes: '',
};

function normalizeTopicScopeItem(raw: unknown, maxLen: number): string {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return '';
  return text.slice(0, maxLen);
}

export function normalizeTopicScopeList(raw: unknown, maxItems: number): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const text = normalizeTopicScopeItem(item, 200);
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function normalizeTopicScopeNotes(raw: unknown): string {
  return normalizeTopicScopeItem(raw, TOPIC_SCOPE_NOTES_MAX);
}

export function normalizeTopicScope(raw: unknown): MonitorTopicScope {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_TOPIC_SCOPE };
  const o = raw as Record<string, unknown>;
  return {
    focus: normalizeTopicScopeList(o.focus, TOPIC_SCOPE_FOCUS_MAX),
    exclude: normalizeTopicScopeList(o.exclude, TOPIC_SCOPE_EXCLUDE_MAX),
    notes: normalizeTopicScopeNotes(o.notes),
  };
}

export function parseTopicScopeFromPlan(raw: unknown): MonitorTopicScope {
  return normalizeTopicScope(raw);
}

export function topicScopeEquals(a: MonitorTopicScope, b: MonitorTopicScope): boolean {
  if (a.notes !== b.notes) return false;
  if (a.focus.length !== b.focus.length || a.exclude.length !== b.exclude.length) return false;
  for (let i = 0; i < a.focus.length; i++) {
    if (a.focus[i] !== b.focus[i]) return false;
  }
  for (let i = 0; i < a.exclude.length; i++) {
    if (a.exclude[i] !== b.exclude[i]) return false;
  }
  return true;
}

export function serializeTopicScopeForMatch(scope: MonitorTopicScope): {
  focusLine: string;
  excludeLine: string;
  notesLine: string;
} {
  const focus = scope.focus.length ? `Focus: ${scope.focus.join(', ')}` : '';
  const exclude = scope.exclude.length ? `Exclude: ${scope.exclude.join(', ')}` : '';
  const notes = scope.notes.trim() ? `Scope Notes: ${scope.notes.trim()}` : '';
  return { focusLine: focus, excludeLine: exclude, notesLine: notes };
}

/** Structured topic-scope block for prompt injection */
export function formatTopicScopeForPrompt(scope: MonitorTopicScope): string {
  const normalized = normalizeTopicScope(scope);
  const lines: string[] = [];
  if (normalized.focus.length) {
    lines.push(`Focus (track): ${normalized.focus.join('; ')}`);
  }
  if (normalized.exclude.length) {
    lines.push(`Exclude (do not surface as standalone progress): ${normalized.exclude.join('; ')}`);
  }
  if (normalized.notes.trim()) {
    lines.push(`Scope notes: ${normalized.notes.trim()}`);
  }
  return lines.join('\n');
}
