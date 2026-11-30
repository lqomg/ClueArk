import i18n from '@/i18n';

export function sourceAdmissionLabel(enabled: boolean): string {
  return enabled ? i18n.t('source.available') : i18n.t('source.hardStopped');
}

/** Meaningful only when enabled; hard-stopped sources do not show slow-poll labels */
export function sourceBindingPollLabel(monitoredByCount: number): string {
  const n = Number.isFinite(monitoredByCount) ? Math.max(0, Math.floor(monitoredByCount)) : 0;
  if (n > 0) return i18n.t('source.boundCount', { count: n });
  return i18n.t('source.unboundSlowPoll');
}

export function sourceStatusFilterEnum(): Record<
  string,
  { text: string; status: 'Success' | 'Default' }
> {
  return {
    true: { text: i18n.t('source.available'), status: 'Success' },
    false: { text: i18n.t('source.hardStopped'), status: 'Default' },
  };
}

/** @deprecated Use sourceStatusFilterEnum() */
export const SOURCE_STATUS_FILTER_ENUM = {
  true: { text: 'Available', status: 'Success' as const },
  false: { text: 'Hard-disabled', status: 'Default' as const },
};

export function sourceEnabledFieldExtra(): string {
  return i18n.t('source.enabledExtra');
}

export function sourcePollIntervalFieldExtra(): string {
  return i18n.t('source.pollIntervalExtra');
}

/** @deprecated Use sourceEnabledFieldExtra() */
export const SOURCE_ENABLED_FIELD_EXTRA = '';
/** @deprecated Use sourcePollIntervalFieldExtra() */
export const SOURCE_POLL_INTERVAL_FIELD_EXTRA = '';
