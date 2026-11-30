import i18n from '@/i18n';

/** 平台设置字段文案（走 i18n；key 如 policy.lookbackDays） */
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

/** @deprecated 使用 getCronCustomExtra()，语言切换时需现算 */
export const CRON_CUSTOM_EXTRA: Record<string, string> = {};
