import { MONITOR_SOURCE_ROLE } from './monitor-source-role';
import { isWeakPrimaryCandidate } from './monitor-weak-primary.util';

export const MONITOR_SOURCE_COVERAGE_STATUSES = ['ready', 'weak', 'no_sources'] as const;

export type MonitorSourceCoverageStatus =
  (typeof MONITOR_SOURCE_COVERAGE_STATUSES)[number];

export type CoverageEvalBinding = {
  sourceId: string;
  role: string;
};

export type CoverageEvalSourceMeta = {
  id: string;
  displayName?: string;
  url?: string;
  note?: string;
  /** web.mode === sitemap 不可作合格一手 */
  webMode?: string;
};

/** 仅按是否绑定信源；质量评估请用 evaluateSourceCoverage */
export function resolveMonitorSourceCoverageStatus(
  sourceCount: number,
): MonitorSourceCoverageStatus {
  if (sourceCount <= 0) return 'no_sources';
  return 'ready';
}

/**
 * 按绑定质量评估覆盖：
 * - 0 源 → no_sources
 * - 无合格一手（无 primary，或 primary 全是弱页/sitemap）→ weak
 * - 否则 ready
 */
export function evaluateSourceCoverage(input: {
  sourceCount: number;
  bindings?: CoverageEvalBinding[];
  sourcesMeta?: CoverageEvalSourceMeta[];
}): MonitorSourceCoverageStatus {
  if (input.sourceCount <= 0) return 'no_sources';

  const metaById = new Map((input.sourcesMeta ?? []).map((s) => [s.id, s]));
  const bindings = input.bindings ?? [];
  const primaries = bindings.filter((b) =>
    String(b.role || '').startsWith('primary'),
  );

  if (!primaries.length) {
    return 'weak';
  }

  const strongPrimary = primaries.some((b) => {
    const meta = metaById.get(b.sourceId);
    if (!meta) return true; // 缺元数据时不误伤
    if (String(meta.webMode || '') === 'sitemap') return false;
    return !isWeakPrimaryCandidate({
      displayName: meta.displayName,
      url: meta.url,
      note: meta.note,
    });
  });

  return strongPrimary ? 'ready' : 'weak';
}

export function primaryRoleIsSubjectFeed(role: string): boolean {
  return role === MONITOR_SOURCE_ROLE.PrimarySubjectFeed || role.startsWith('primary');
}
