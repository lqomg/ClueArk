import i18n from '@/i18n';

/** Platform settings field labels (via i18n; keys like policy.lookbackDays) */
export function getPolicyLabel(key: string): string {
  return i18n.t(key);
}

export function getPolicyTooltip(key: string): string | undefined {
  const tip = i18n.t(key, { defaultValue: '' });
  return tip ? tip : undefined;
}

export function getCronCustomExtra(): Record<string, string> {
  return {
    'policy.cronCustomReconcileHint': i18n.t('policy.cronCustomReconcileHint'),
  };
}

/** @deprecated Use getCronCustomExtra(); recompute when locale changes */
export const CRON_CUSTOM_EXTRA: Record<string, string> = {};
