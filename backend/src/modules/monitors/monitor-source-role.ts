export const MONITOR_SOURCE_ROLE = {
  Reference: 'reference_source',
  PrimarySubjectFeed: 'primary_subject_feed',
  NoisyContext: 'noisy_context_source',
} as const;

export type MonitorSourceRole = (typeof MONITOR_SOURCE_ROLE)[keyof typeof MONITOR_SOURCE_ROLE];

export const MONITOR_SOURCE_ROLES = [
  MONITOR_SOURCE_ROLE.Reference,
  MONITOR_SOURCE_ROLE.PrimarySubjectFeed,
  MONITOR_SOURCE_ROLE.NoisyContext,
] as const satisfies readonly MonitorSourceRole[];

export const MONITOR_FEED_STRICTNESS = {
  Filtered: 'filtered',
  All: 'all',
} as const;

export type MonitorFeedStrictness =
  (typeof MONITOR_FEED_STRICTNESS)[keyof typeof MONITOR_FEED_STRICTNESS];

export const MONITOR_FEED_STRICTNESS_VALUES = [
  MONITOR_FEED_STRICTNESS.Filtered,
  MONITOR_FEED_STRICTNESS.All,
] as const satisfies readonly MonitorFeedStrictness[];

export type NormalizedMonitorSourceBinding = {
  sourceId: string;
  role: MonitorSourceRole;
  feedStrictness: MonitorFeedStrictness;
};

export type MonitorSourceBindingLike = {
  sourceId?: unknown;
  role?: unknown;
  feedStrictness?: unknown;
};

export function normalizeMonitorSourceRole(value: unknown): MonitorSourceRole {
  return MONITOR_SOURCE_ROLES.includes(value as MonitorSourceRole)
    ? (value as MonitorSourceRole)
    : MONITOR_SOURCE_ROLE.Reference;
}

export function normalizeFeedStrictness(
  value: unknown,
  role: MonitorSourceRole,
): MonitorFeedStrictness {
  if (role !== MONITOR_SOURCE_ROLE.PrimarySubjectFeed) {
    return MONITOR_FEED_STRICTNESS.Filtered;
  }
  return value === MONITOR_FEED_STRICTNESS.All
    ? MONITOR_FEED_STRICTNESS.All
    : MONITOR_FEED_STRICTNESS.Filtered;
}

export function normalizeMonitorSourceBinding(
  row: MonitorSourceBindingLike,
): NormalizedMonitorSourceBinding | null {
  const sourceId = String(row?.sourceId ?? '').trim();
  if (!sourceId) return null;
  const role = normalizeMonitorSourceRole(row?.role);
  return {
    sourceId,
    role,
    feedStrictness: normalizeFeedStrictness(row?.feedStrictness, role),
  };
}

export function normalizeMonitorSourceBindings(
  bindings: unknown,
  fallbackSourceIds: unknown[] = [],
): NormalizedMonitorSourceBinding[] {
  const out: NormalizedMonitorSourceBinding[] = [];
  const seen = new Set<string>();

  if (Array.isArray(bindings)) {
    for (const row of bindings as MonitorSourceBindingLike[]) {
      const normalized = normalizeMonitorSourceBinding(row);
      if (!normalized || seen.has(normalized.sourceId)) continue;
      seen.add(normalized.sourceId);
      out.push(normalized);
    }
  }

  for (const value of fallbackSourceIds) {
    const sourceId = String(value ?? '').trim();
    if (!sourceId || seen.has(sourceId)) continue;
    seen.add(sourceId);
    out.push({
      sourceId,
      role: MONITOR_SOURCE_ROLE.Reference,
      feedStrictness: MONITOR_FEED_STRICTNESS.Filtered,
    });
  }

  return out;
}

/**
 * Denormalized projection helper: unique sourceIds from bindings (source of truth).
 * Monitor.sourceIds must stay in sync with sourceBindings on every write.
 */
export function sourceIdsFromBindings(
  bindings: Array<{ sourceId?: unknown }> | null | undefined,
): string[] {
  if (!Array.isArray(bindings)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const row of bindings) {
    const sourceId = String(row?.sourceId ?? '').trim();
    if (!sourceId || seen.has(sourceId)) continue;
    seen.add(sourceId);
    out.push(sourceId);
  }
  return out;
}

export function primarySubjectFeedBindings(
  bindings: unknown,
  fallbackSourceIds: unknown[] = [],
): { sourceId: string; feedStrictness: MonitorFeedStrictness }[] {
  return normalizeMonitorSourceBindings(bindings, fallbackSourceIds)
    .filter((binding) => binding.role === MONITOR_SOURCE_ROLE.PrimarySubjectFeed)
    .map((binding) => ({
      sourceId: binding.sourceId,
      feedStrictness: binding.feedStrictness,
    }));
}

export function bindingFeedStrictnessForSource(
  bindings: unknown,
  fallbackSourceIds: unknown[],
  sourceId: string,
): MonitorFeedStrictness {
  const normalized = normalizeMonitorSourceBindings(bindings, fallbackSourceIds);
  const row = normalized.find((binding) => binding.sourceId === sourceId);
  if (!row || row.role !== MONITOR_SOURCE_ROLE.PrimarySubjectFeed) {
    return MONITOR_FEED_STRICTNESS.Filtered;
  }
  return row.feedStrictness;
}
