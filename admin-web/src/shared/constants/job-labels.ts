import i18n from '@/i18n';
import { JOB_STATUSES } from '@/shared/constants';

export function jobTypeLabel(type: string): string {
  return i18n.t(`job.type.${type}`, { defaultValue: type });
}

export function jobTypeHint(type: string): string {
  return i18n.t(`job.hint.${type}`, { defaultValue: type });
}

export function jobStatusLabel(status: string): string {
  return i18n.t(`job.status.${status}`, { defaultValue: status });
}

export function sourceKindLabel(kind: string | null | undefined): string {
  if (!kind) return '';
  return i18n.t(`job.sourceKind.${kind}`, { defaultValue: kind });
}

export function jobStatusValueEnum(): Record<string, { text: string }> {
  return Object.fromEntries(JOB_STATUSES.map((s) => [s, { text: jobStatusLabel(s) }]));
}
