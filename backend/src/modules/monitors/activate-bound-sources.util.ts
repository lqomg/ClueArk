import {
  MONITOR_FEED_STRICTNESS,
  MONITOR_SOURCE_ROLE,
  type NormalizedMonitorSourceBinding,
} from './monitor-source-role';

export const ACTIVATE_BOUND_SOURCES_MODES = ['merge', 'replace'] as const;
export type ActivateBoundSourcesMode = (typeof ACTIVATE_BOUND_SOURCES_MODES)[number];

export const ACTIVATE_BOUND_SOURCES_MAX = 50;

export function normalizeActivateBoundSourcesMode(raw: unknown): ActivateBoundSourcesMode {
  return raw === 'replace' ? 'replace' : 'merge';
}

/**
 * Resolve the next sourceId list for Heng activateBoundSources.
 * - replace: incoming only
 * - merge (default): previous ∪ incoming (stable: keep prior order, append new)
 */
export function resolveActivateSourceIds(input: {
  mode: ActivateBoundSourcesMode;
  previousIds: string[];
  incomingIds: string[];
  max?: number;
}): { ok: true; nextIds: string[]; addedIds: string[] } | { ok: false; error: 'too_many_sources' } {
  const max = input.max ?? ACTIVATE_BOUND_SOURCES_MAX;
  const previousIds = uniqueIds(input.previousIds);
  const incomingIds = uniqueIds(input.incomingIds);

  let nextIds: string[];
  if (input.mode === 'replace') {
    nextIds = incomingIds;
  } else {
    const seen = new Set(previousIds);
    nextIds = [...previousIds];
    for (const id of incomingIds) {
      if (seen.has(id)) continue;
      seen.add(id);
      nextIds.push(id);
    }
  }

  if (nextIds.length > max) {
    return { ok: false, error: 'too_many_sources' };
  }

  const prevSet = new Set(previousIds);
  const addedIds = nextIds.filter((id) => !prevSet.has(id));
  return { ok: true, nextIds, addedIds };
}

/**
 * Build sourceBindings for activateBoundSources.
 * When primaryIds is empty, returns null so applyPatchSources can preserve/infer roles.
 */
export function buildActivateSourceBindings(input: {
  nextIds: string[];
  previousBindings: NormalizedMonitorSourceBinding[];
  primaryIds: string[];
}): Array<{
  sourceId: string;
  role: (typeof MONITOR_SOURCE_ROLE)[keyof typeof MONITOR_SOURCE_ROLE];
  feedStrictness?: (typeof MONITOR_FEED_STRICTNESS)[keyof typeof MONITOR_FEED_STRICTNESS];
}> | null {
  const primarySet = new Set(input.primaryIds);
  if (!primarySet.size) return null;

  const prevById = new Map(input.previousBindings.map((b) => [b.sourceId, b]));
  return input.nextIds.map((sourceId) => {
    if (primarySet.has(sourceId)) {
      const prev = prevById.get(sourceId);
      return {
        sourceId,
        role: MONITOR_SOURCE_ROLE.PrimarySubjectFeed,
        feedStrictness: prev?.feedStrictness ?? MONITOR_FEED_STRICTNESS.Filtered,
      };
    }
    const prev = prevById.get(sourceId);
    if (prev) {
      return {
        sourceId,
        role: prev.role,
        feedStrictness: prev.feedStrictness,
      };
    }
    return {
      sourceId,
      role: MONITOR_SOURCE_ROLE.Reference,
      feedStrictness: MONITOR_FEED_STRICTNESS.Filtered,
    };
  });
}

function uniqueIds(ids: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of ids) {
    const id = String(raw ?? '').trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}
