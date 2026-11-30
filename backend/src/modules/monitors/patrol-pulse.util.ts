/** Patrol pulse / home watch duty report: public DTOs and time synthesis (no I/O). */

import { sourceLastSuccessRaw } from '../sources/adapters/source-last-success.util';

export const PATROL_STATS_RECENT_HOURS = 24;

export type PatrolPulsePublic = {
  lastPatrolAt: string | null;
  sourceCount: number;
  dropCount: number;
  reviewedCount: number;
  showFilterLine: boolean;
};

export type PatrolDutyReportPublic = {
  lastPatrolAt: string | null;
  monitorCount: number;
  sourceCount: number;
  dropCount: number;
  reviewedCount: number;
  showFilterLine: boolean;
};

export function emptyPatrolPulse(sourceCount = 0): PatrolPulsePublic {
  return {
    lastPatrolAt: null,
    sourceCount,
    dropCount: 0,
    reviewedCount: 0,
    showFilterLine: false,
  };
}

/** Per-source patrol timestamp: prefer crawl.lastSuccessAt; else lastPolledAt. */
export function sourcePatrolAt(doc: {
  kind?: string | null;
  lastPolledAt?: Date | string | null;
  crawl?: { lastSuccessAt?: Date | string | null } | null;
}): Date | null {
  return toDate(sourceLastSuccessRaw(doc) ?? null);
}

export function maxDate(dates: Array<Date | null | undefined>): Date | null {
  let best: Date | null = null;
  for (const d of dates) {
    if (!d || Number.isNaN(d.getTime())) continue;
    if (!best || d.getTime() > best.getTime()) best = d;
  }
  return best;
}

export function shouldShowFilterLine(dropCount: number): boolean {
  return dropCount > 0;
}

export function buildPatrolPulsePublic(input: {
  sourceCount: number;
  lastPatrolAt: Date | null;
  dropCount: number;
  reviewedCount: number;
}): PatrolPulsePublic {
  const dropCount = Math.max(0, Math.floor(input.dropCount) || 0);
  const reviewedCount = Math.max(0, Math.floor(input.reviewedCount) || 0);
  return {
    lastPatrolAt: input.lastPatrolAt ? input.lastPatrolAt.toISOString() : null,
    sourceCount: Math.max(0, Math.floor(input.sourceCount) || 0),
    dropCount,
    reviewedCount,
    showFilterLine: shouldShowFilterLine(dropCount),
  };
}

function toDate(raw: Date | string | null | undefined): Date | null {
  if (raw == null) return null;
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}
