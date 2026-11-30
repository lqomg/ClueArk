/**
 * Monitor final-judge config (LLM author: wake|drop + development copy).
 * Semantic/keyword admission lives in admission, not here.
 * Single source for judgment criteria: criteriaPrompt (falls back to criteriaPromptDefault);
 * attach / delta / author all read the same criteria.
 */
export type MonitorJudgeSettings = {
  /** Alert quote / push body max chars (code default; usually hidden in UI) */
  quoteMaxLength: number;
  /** Judgment criteria prompt; empty uses monitor criteriaPromptDefault */
  criteriaPrompt: string;
};

export const MONITOR_JUDGE_KEYS = [
  'quoteMaxLength',
  'criteriaPrompt',
] as const satisfies ReadonlyArray<keyof MonitorJudgeSettings>;