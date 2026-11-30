/** Internal monitor tracking contract: what counts as development and when to alert. */
export const MONITOR_TRACK_MODES = ['state_change', 'activity', 'threshold'] as const;
export type MonitorTrackMode = (typeof MONITOR_TRACK_MODES)[number];

export const MONITOR_NOTIFY_POLICIES = ['all', 'important', 'off'] as const;
export type MonitorNotifyPolicy = (typeof MONITOR_NOTIFY_POLICIES)[number];

export function normalizeMonitorTrackMode(raw: unknown): MonitorTrackMode {
  const v = String(raw ?? '').trim();
  return (MONITOR_TRACK_MODES as readonly string[]).includes(v)
    ? (v as MonitorTrackMode)
    : 'state_change';
}

export function normalizeMonitorNotifyPolicy(raw: unknown): MonitorNotifyPolicy {
  const v = String(raw ?? '').trim();
  return (MONITOR_NOTIFY_POLICIES as readonly string[]).includes(v)
    ? (v as MonitorNotifyPolicy)
    : 'important';
}
