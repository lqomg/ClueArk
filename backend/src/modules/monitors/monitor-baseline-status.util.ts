/** 冷启动基线交付状态：创建成功 = createStatus=ready 且 baseline 非 pending */

export const MONITOR_BASELINE_STATUSES = [
  'pending',
  'catching_up',
  'ready',
  'empty',
  'limited',
] as const;
export type MonitorBaselineStatus = (typeof MONITOR_BASELINE_STATUSES)[number];

export function normalizeMonitorBaselineStatus(
  raw: unknown,
  createStatus?: string,
): MonitorBaselineStatus {
  const v = typeof raw === 'string' ? raw.trim() : '';
  if (
    v === 'pending' ||
    v === 'catching_up' ||
    v === 'ready' ||
    v === 'empty' ||
    v === 'limited'
  ) {
    return v;
  }
  // 历史监控无字段：已 ready 的视为基线已交付
  if (createStatus === 'processing') return 'pending';
  return 'ready';
}
