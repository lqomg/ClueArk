/** Cold-start baseline delivery: create success = createStatus=ready and baseline not pending */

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
  // Legacy monitors without field: treat ready as baseline delivered
  if (createStatus === 'processing') return 'pending';
  return 'ready';
}
