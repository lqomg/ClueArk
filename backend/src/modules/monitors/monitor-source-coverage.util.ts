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
  /** web.mode === sitemap is not a qualified primary source */
  webMode?: string;
};

/** By bound source count only; use evaluateSourceCoverage for quality */
export function resolveMonitorSourceCoverageStatus(
  sourceCount: number,
): MonitorSourceCoverageStatus {
  if (sourceCount <= 0) return 'no_sources';
  return 'ready';
}

/**
 * Evaluate coverage from binding quality:
 * - 0 sources → no_sources
 * - no qualified primary (no primary, or all primary are weak pages/sitemap) → weak
 * - otherwise ready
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
    if (!meta) return true; // missing metadata: do not penalize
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
