import type { MonitorDevelopment } from '@/types/models';

/** 与 TIME_CONTRACT：活动提示阈值一致（≥ 1 小时才显示「更新于 / 有更新」） */
export const DEVELOPMENT_ACTIVITY_HINT_MS = 60 * 60 * 1000;

function parseAt(iso: string | null | undefined): number {
  if (!iso) return NaN;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : NaN;
}

/** 故事主戳（排序次键 / 行上主时间） */
export function developmentPrimaryAtMs(item: MonitorDevelopment): number {
  return parseAt(item.occurredAt || item.timelineAt || '');
}

/**
 * 专题时间线排序键：最近实质活动优先（upsert_text 后顶到前面），
 * 否则回退主戳。主戳文案仍用 occurredAt，不因排序改写。
 */
export function developmentActivityAtMs(item: MonitorDevelopment): number {
  const primary = developmentPrimaryAtMs(item);
  const activity = parseAt(item.lastMeaningfulAt);
  if (Number.isFinite(activity) && Number.isFinite(primary)) return Math.max(activity, primary);
  if (Number.isFinite(activity)) return activity;
  if (Number.isFinite(primary)) return primary;
  return 0;
}

/** 是否展示「有更新 / 更新于」：活动戳明显晚于主戳 */
export function developmentHasSubstantiveUpdate(
  item: Pick<MonitorDevelopment, 'occurredAt' | 'timelineAt' | 'lastMeaningfulAt'>,
  thresholdMs = DEVELOPMENT_ACTIVITY_HINT_MS,
): boolean {
  const primary = parseAt(item.occurredAt || item.timelineAt || '');
  const activity = parseAt(item.lastMeaningfulAt);
  if (!Number.isFinite(primary) || !Number.isFinite(activity)) return false;
  return activity - primary >= thresholdMs;
}

export function sortTopicDevelopments(developments: MonitorDevelopment[]): MonitorDevelopment[] {
  return [...developments].sort((a, b) => {
    const byActivity = developmentActivityAtMs(b) - developmentActivityAtMs(a);
    if (byActivity !== 0) return byActivity;
    const byPrimary = developmentPrimaryAtMs(b) - developmentPrimaryAtMs(a);
    if (byPrimary !== 0) return byPrimary;
    return String(b.id).localeCompare(String(a.id));
  });
}
