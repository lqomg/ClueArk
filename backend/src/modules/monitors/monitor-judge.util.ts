import type { MonitorJudgeSettings } from './monitor-judge.types';
import { MONITOR_JUDGE_KEYS } from './monitor-judge.types';

const CRITERIA_PROMPT_MAX = 2000;

/** Code defaults for final-judge on new monitors (quote length, etc.); criteria written on create path */
export const DEFAULT_MONITOR_JUDGE: MonitorJudgeSettings = {
  quoteMaxLength: 4000,
  criteriaPrompt: '',
};

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

/** Sanitize criteria prompt: trim, max length, strip common injection prefixes */
export function sanitizeCriteriaPrompt(raw: unknown, fallback = ''): string {
  let s = typeof raw === 'string' ? raw : fallback;
  s = s.replace(/\r\n/g, '\n').trim();
  s = s.replace(/^(system\s*:|ignore\s+previous\s+instructions\s*:?)\s*/i, '');
  return s.slice(0, CRITERIA_PROMPT_MAX);
}

/** Deep-copy user-facing fields from code defaults (new monitor) */
export function pickMonitorJudge(
  raw?: MonitorJudgeSettings | null,
): MonitorJudgeSettings {
  return normalizeMonitorJudge(raw);
}

/**
 * From PATCH DTO / plain object, keep only known fields that were present and not undefined.
 * Avoids class-transformer turning omitted keys into own property=undefined, then normalize falling back to defaults.
 */
export function pickDefinedJudgePatch(
  raw: Partial<MonitorJudgeSettings> | Record<string, unknown> | null | undefined,
): Partial<MonitorJudgeSettings> {
  if (!raw || typeof raw !== 'object') return {};
  const allowed = new Set<string>(MONITOR_JUDGE_KEYS);
  const out: Partial<MonitorJudgeSettings> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!allowed.has(key) || value === undefined) continue;
    (out as Record<string, unknown>)[key] = value;
  }
  return out;
}

/** Validate and clamp monitor final-judge config (known fields only) */
export function normalizeMonitorJudge(
  raw: Partial<MonitorJudgeSettings> | null | undefined,
): MonitorJudgeSettings {
  const d = DEFAULT_MONITOR_JUDGE;
  const r = raw ?? {};
  return {
    quoteMaxLength: clampInt(r.quoteMaxLength, 200, 8000, d.quoteMaxLength),
    criteriaPrompt: sanitizeCriteriaPrompt(r.criteriaPrompt, d.criteriaPrompt),
  };
}

/** Effective criteria: non-empty user value wins; else create-time snapshot default */
export function resolveEffectiveCriteriaPrompt(
  judge: MonitorJudgeSettings,
  promptDefault: string | null | undefined,
): string {
  const custom = sanitizeCriteriaPrompt(judge.criteriaPrompt, '');
  if (custom) return custom;
  return sanitizeCriteriaPrompt(promptDefault, '');
}