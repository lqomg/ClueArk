/** 监控是否已软删（含不存在） */
export function isMonitorDeleted(
  doc: { deletedAt?: Date | null } | null | undefined,
): boolean {
  return !doc || doc.deletedAt != null;
}

export const MONITOR_DELETED_SKIP = {
  action: 'skip' as const,
  reason: 'monitor_deleted' as const,
};
