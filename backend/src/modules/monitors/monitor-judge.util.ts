import type { MonitorJudgeSettings } from './monitor-judge.types';
import { MONITOR_JUDGE_KEYS } from './monitor-judge.types';

const CRITERIA_PROMPT_MAX = 2000;

/** 新建监控的代码默认终审字段（quote 长度等）；准则由创建路径写入 */
export const DEFAULT_MONITOR_JUDGE: MonitorJudgeSettings = {
  quoteMaxLength: 4000,
  criteriaPrompt: '',
};

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

/** 清洗评判提示词：去首尾空白、长度上限、剥离常见注入前缀 */
export function sanitizeCriteriaPrompt(raw: unknown, fallback = ''): string {
  let s = typeof raw === 'string' ? raw : fallback;
  s = s.replace(/\r\n/g, '\n').trim();
  s = s.replace(/^(system\s*:|ignore\s+previous\s+instructions\s*:?)\s*/i, '');
  return s.slice(0, CRITERIA_PROMPT_MAX);
}

/** 从代码默认深拷贝用户向字段（新建监控） */
export function pickMonitorJudge(
  raw?: MonitorJudgeSettings | null,
): MonitorJudgeSettings {
  return normalizeMonitorJudge(raw);
}

/**
 * 从 PATCH DTO / 普通对象中只保留「已出现且非 undefined」的已知字段。
 * 避免 class-transformer 把未提交键变成 own property=undefined，再经 normalize 回落到代码默认。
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

/** 校验并钳制监控终审配置（只保留已知字段） */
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

/** 解析生效提示词：用户非空优先，否则用创建时快照默认 */
export function resolveEffectiveCriteriaPrompt(
  judge: MonitorJudgeSettings,
  promptDefault: string | null | undefined,
): string {
  const custom = sanitizeCriteriaPrompt(judge.criteriaPrompt, '');
  if (custom) return custom;
  return sanitizeCriteriaPrompt(promptDefault, '');
}
