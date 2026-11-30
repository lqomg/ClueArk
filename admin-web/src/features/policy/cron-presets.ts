import i18n from '@/i18n';

export const CRON_PRESET_CUSTOM = '__custom__';

const RECONCILE_CRON_PRESET_DEFS = [
  { value: '*/5 * * * *', labelKey: 'policy.cronPreset.every5m' },
  { value: '*/10 * * * *', labelKey: 'policy.cronPreset.every10m' },
  { value: '*/15 * * * *', labelKey: 'policy.cronPreset.every15m' },
  { value: '*/30 * * * *', labelKey: 'policy.cronPreset.every30m' },
  { value: '0 * * * *', labelKey: 'policy.cronPreset.hourly' },
  { value: '0 */2 * * *', labelKey: 'policy.cronPreset.every2h' },
  { value: '0 */6 * * *', labelKey: 'policy.cronPreset.every6h' },
  { value: '0 0 * * *', labelKey: 'policy.cronPreset.daily0' },
  { value: CRON_PRESET_CUSTOM, labelKey: 'policy.cronPreset.custom' },
] as const;

export function getReconcileCronPresets(): Array<{ value: string; label: string }> {
  return RECONCILE_CRON_PRESET_DEFS.map((p) => ({
    value: p.value,
    label: i18n.t(p.labelKey),
  }));
}

/** @deprecated Use getReconcileCronPresets() */
export const RECONCILE_CRON_PRESETS = RECONCILE_CRON_PRESET_DEFS.map((p) => ({
  value: p.value,
  get label() {
    return i18n.t(p.labelKey);
  },
}));

export function matchCronPreset(
  cron: string,
  presets: ReadonlyArray<{ value: string }>,
): string {
  const normalized = cron.trim();
  const hit = presets.find((p) => p.value !== CRON_PRESET_CUSTOM && p.value === normalized);
  return hit?.value ?? CRON_PRESET_CUSTOM;
}
