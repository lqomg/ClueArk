import {
  HENG_OPTION_DETAIL_MAX,
  HENG_OPTION_ID_MAX,
  HENG_OPTION_LABEL_MAX,
  HENG_QUESTION_HINT_MAX,
  HENG_QUESTION_ID_MAX,
  HENG_QUESTION_PROMPT_MAX,
} from './heng-session.limits';

export type HengChoiceOption = {
  id: string;
  label: string;
  detail: string;
};

export type HengQuestion = {
  id: string;
  prompt: string;
  hint: string;
  selection: 'single' | 'multi';
  options: HengChoiceOption[];
};

export function userHasNamedSubject(
  history: Array<{ role: string; text: string }>,
  userText: string,
): boolean {
  const corpus = [
    ...history.filter((message) => message.role === 'user').map((message) => message.text),
    userText,
  ].join('\n');
  const stripped = corpus
    .replace(/你好|您好|嗨|哈喽|在吗|早上好|下午好|晚上好|谢谢|感谢|hi|hello|hey/gi, '')
    .replace(/[\s.,!?，。！？、~～:：;；"'“”‘’（）()[\]【】]/g, '');
  return stripped.length >= 2;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function parseMaybeJson(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const text = value.trim();
  if (!text.startsWith('{') && !text.startsWith('[')) return value;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return value;
  }
}

function clip(value: unknown, max: number): string {
  return String(value ?? '').trim().slice(0, max);
}

function coerceSelection(value: unknown): 'single' | 'multi' | '' {
  const raw = String(value ?? '')
    .trim()
    .toLowerCase();
  if (!raw) return '';
  if (raw === 'single' || raw === '单选' || raw.startsWith('single')) return 'single';
  if (raw === 'multi' || raw === 'multiple' || raw === '多选' || raw.startsWith('multi')) {
    return 'multi';
  }
  return '';
}

/**
   * Lenient normalization: trim long fields, fix selection instead of dropping whole questions on minor LLM drift.
   * Agent chooses single/multi and order; keep at most 3 questions with unique ids.
   */
export function normalizeHengQuestions(input: unknown): HengQuestion[] {
  const rows = Array.isArray(input) ? input : [];
  const questions: HengQuestion[] = [];
  for (const raw of rows) {
    if (questions.length >= 3) break;
    const row = asRecord(raw);
    if (!row) continue;
    const selection = coerceSelection(row.selection);
    if (!selection) continue;
    const prompt = clip(row.prompt, HENG_QUESTION_PROMPT_MAX);
    if (!prompt) continue;
    const options: HengChoiceOption[] = [];
    const rawOptions = Array.isArray(row.options) ? row.options : [];
    for (const rawOption of rawOptions) {
      if (options.length >= 6) break;
      const item = asRecord(rawOption);
      if (!item) continue;
      const label = clip(item.label, HENG_OPTION_LABEL_MAX);
      if (!label) continue;
      const id = clip(item.id, HENG_OPTION_ID_MAX) || label.slice(0, HENG_OPTION_ID_MAX);
      if (options.some((option) => option.id === id)) continue;
      options.push({ id, label, detail: clip(item.detail, HENG_OPTION_DETAIL_MAX) });
    }
    if (options.length < 2) continue;
    let id = clip(row.id, HENG_QUESTION_ID_MAX) || prompt.slice(0, HENG_QUESTION_ID_MAX);
    if (questions.some((question) => question.id === id)) {
      id = `${id.slice(0, Math.max(1, HENG_QUESTION_ID_MAX - 4))}_${questions.length + 1}`;
    }
    questions.push({
      id,
      prompt,
      hint: clip(row.hint, HENG_QUESTION_HINT_MAX),
      selection,
      options,
    });
  }
  return questions;
}

export function questionsFromToolOutput(item: {
  rawItem?: unknown;
  output?: unknown;
}): HengQuestion[] {
  const raw = asRecord(item.rawItem) ?? {};
  const parsed = parseMaybeJson(item.output ?? raw.output);
  const row = asRecord(parsed);
  const text = row && row.type === 'text' ? parseMaybeJson(row.text) : parsed;
  const body = asRecord(text);
  if (body && Array.isArray(body.questions)) return normalizeHengQuestions(body.questions);
  return [];
}

export function questionsFromAskUser(item: { rawItem?: unknown }): HengQuestion[] {
  const raw = asRecord(item.rawItem) ?? {};
  if (String(raw.name ?? '') !== 'ask_user') return [];
  const args = asRecord(parseMaybeJson(raw.arguments)) ?? {};
  return normalizeHengQuestions(args.questions);
}
