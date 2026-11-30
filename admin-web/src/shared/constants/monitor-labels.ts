import i18n from '@/i18n';

export function alertReasonCodeLabel(code: string): string {
  return i18n.t(`monitor.alertReason.${code}`, { defaultValue: code });
}

export function gateReasonCodeLabel(code: string, reasonText?: string): string {
  const c = (code ?? '').trim();
  if (c.startsWith('content_role_')) {
    const role = c.slice('content_role_'.length) || 'unknown';
    return i18n.t('monitor.contentRoleDrop', { role });
  }
  if (c.startsWith('llm_') && (reasonText ?? '').trim()) {
    const label = i18n.t(`monitor.gateReason.${c}`, { defaultValue: '' });
    if (c === 'llm_failed_keep_wake' && label) {
      return i18n.t('monitor.gateReasonKeepWake', { label, reason: reasonText!.trim() });
    }
    return reasonText!.trim();
  }
  const mapped = i18n.t(`monitor.gateReason.${c}`, { defaultValue: '' });
  return mapped || reasonText || c || i18n.t('common.emDash');
}

export function simPresetLabel(key: string): string {
  return i18n.t(`monitor.simPreset.${key}`, { defaultValue: key });
}

export function sourceRoleLabel(key: string): string {
  return i18n.t(`monitor.sourceRole.${key}`, { defaultValue: key });
}

/** @deprecated Use alertReasonCodeLabel */
export const ALERT_REASON_CODE_LABELS: Record<string, string> = new Proxy(
  {},
  { get: (_t, prop: string) => alertReasonCodeLabel(prop) },
);

/** @deprecated Use gateReasonCodeLabel */
export const GATE_REASON_CODE_LABELS: Record<string, string> = new Proxy(
  {},
  { get: (_t, prop: string) => i18n.t(`monitor.gateReason.${prop}`, { defaultValue: prop }) },
);

/** @deprecated Use simPresetLabel */
export const SIM_PRESET_LABELS: Record<string, string> = new Proxy(
  {},
  { get: (_t, prop: string) => simPresetLabel(prop) },
);

/** @deprecated Use sourceRoleLabel */
export const SOURCE_ROLE_LABELS: Record<string, string> = new Proxy(
  {},
  { get: (_t, prop: string) => sourceRoleLabel(prop) },
);
