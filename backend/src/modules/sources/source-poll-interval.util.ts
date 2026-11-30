/** Source poll interval hard guardrails (seconds); not exposed in platform settings. */
export const SOURCE_POLL_MIN_SEC = 60;
export const SOURCE_POLL_MAX_SEC = 86400;

/** Clamp source poll interval to [min, max]; use def (seconds) when invalid. */
export function clampPollIntervalSec(
  raw: number | undefined,
  min = SOURCE_POLL_MIN_SEC,
  max = SOURCE_POLL_MAX_SEC,
  def = 600,
): number {
  const v = Number.isFinite(raw) && raw! > 0 ? Math.floor(raw!) : def;
  return Math.min(max, Math.max(min, v));
}

export function pollIntervalBounds(bounds: {
  defaultSec: number;
  unmonitoredDefaultSec?: number;
}): {
  min: number;
  max: number;
  def: number;
  unmonitoredDef: number;
} {
  const min = SOURCE_POLL_MIN_SEC;
  const max = SOURCE_POLL_MAX_SEC;
  const def = clampPollIntervalSec(bounds.defaultSec, min, max, 600);
  const unmonitoredDef = clampPollIntervalSec(
    bounds.unmonitoredDefaultSec,
    min,
    max,
    43200,
  );
  return { min, max, def, unmonitoredDef };
}

export type PollIntervalBounds = ReturnType<typeof pollIntervalBounds>;

export function resolveEffectivePollIntervalSec(input: {
  pollIntervalSec?: number | null;
  monitoredByCount?: number | null;
  bounds: PollIntervalBounds;
}): number {
  const base = clampPollIntervalSec(
    input.pollIntervalSec ?? undefined,
    input.bounds.min,
    input.bounds.max,
    input.bounds.def,
  );
  const monitoredByCount = Number(input.monitoredByCount ?? 0);
  if (monitoredByCount > 0) return base;
  return Math.max(base, input.bounds.unmonitoredDef);
}

export function shouldDeferUnmonitoredPoll(input: {
  now: Date;
  lastPolledAt?: Date | null;
  nextPollAt?: Date | null;
  pollIntervalSec?: number | null;
  monitoredByCount?: number | null;
  bounds: PollIntervalBounds;
}): Date | null {
  const monitoredByCount = Number(input.monitoredByCount ?? 0);
  if (monitoredByCount > 0) return null;

  const intervalSec = resolveEffectivePollIntervalSec({
    pollIntervalSec: input.pollIntervalSec,
    monitoredByCount,
    bounds: input.bounds,
  });
  const anchor = input.lastPolledAt ?? input.nextPollAt ?? input.now;
  const deferredUntil = new Date(anchor.getTime() + intervalSec * 1000);
  return deferredUntil > input.now ? deferredUntil : null;
}
