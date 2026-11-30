import i18n from '@/i18n';
import type { AdminMonitorListItem } from '@/shared/types';

export type MonitorSourceCoverageStatus = NonNullable<AdminMonitorListItem['sourceCoverageStatus']>;

export const sourceCoverageColor: Record<MonitorSourceCoverageStatus, string> = {
  ready: 'success',
  weak: 'warning',
  no_sources: 'error',
};

export function sourceCoverageLabel(status: MonitorSourceCoverageStatus): string {
  return i18n.t(`monitors.coverage.${status}`);
}

export function resolveSourceCoverageStatus(
  status: AdminMonitorListItem['sourceCoverageStatus'] | undefined,
  sourceCount: number,
): MonitorSourceCoverageStatus {
  if (status === 'ready' || status === 'weak' || status === 'no_sources') return status;
  return sourceCount > 0 ? 'ready' : 'no_sources';
}
