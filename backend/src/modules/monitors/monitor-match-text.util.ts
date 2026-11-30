import { normalizeTopicScope, serializeTopicScopeForMatch, type MonitorTopicScope } from './topic-scope.util';

export type MonitorMatchTextInput = {
  topicPrompt?: unknown;
  description?: unknown;
  keywords?: unknown;
  entities?: unknown;
  topicScope?: unknown;
  tuning?: {
    extraEntities?: unknown;
    extraKeywords?: unknown;
    vectorAddendum?: unknown;
  } | null;
};

function normalizeText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of value) {
    const text = normalizeText(raw);
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out;
}

function joinLabeled(label: string, values: string[]): string {
  return values.length ? `${label}: ${values.join(', ')}` : '';
}

export function buildMonitorMatchText(input: MonitorMatchTextInput): string {
  const topic = normalizeText(input.topicPrompt);
  const description = normalizeText(input.description);
  const entities = normalizeList(input.entities);
  const keywords = normalizeList(input.keywords);
  const scope: MonitorTopicScope = normalizeTopicScope(input.topicScope);
  const { focusLine, excludeLine, notesLine } = serializeTopicScopeForMatch(scope);
  const tuningEntities = normalizeList(input.tuning?.extraEntities);
  const tuningKeywords = normalizeList(input.tuning?.extraKeywords);
  const tuningVectorAddendum = normalizeText(input.tuning?.vectorAddendum);

  return [
    topic ? `Topic: ${topic}` : '',
    description ? `Description: ${description}` : '',
    focusLine,
    excludeLine,
    notesLine,
    joinLabeled('Entities', entities),
    joinLabeled('Keywords', keywords),
    joinLabeled('Tuning Entities', tuningEntities),
    joinLabeled('Tuning Keywords', tuningKeywords),
    tuningVectorAddendum ? `Tuning Vector Guidance: ${tuningVectorAddendum}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}
