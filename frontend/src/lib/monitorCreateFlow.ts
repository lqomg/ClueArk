/** Aligned with backend MonitorCreateStep (excludes done) */

/** After monitorId, if still before describe past this delay, show "check back later" */
export const MONITOR_CREATE_LEAVE_ACTIONS_DELAY_MS = 8000;

export const MONITOR_CREATE_STEPS = [
  'understand',
  'describe',
  'sources',
  'embedding',
  'saving',
  'backfill',
  'bootstrap',
] as const;

export type MonitorCreateStepId = (typeof MONITOR_CREATE_STEPS)[number] | 'done';

export type MonitorCreateStatusValue = 'processing' | 'ready' | 'failed';

export type MonitorBaselineStatus = 'pending' | 'catching_up' | 'ready' | 'empty' | 'limited';

export type MonitorListLifecycle = 'creating' | 'ready' | 'failed';

/** Development empty-state copy: prefer cold-start baselineStatus */
export type DevelopmentEmptyI18nKey =
  | 'monitors.baseline.pending'
  | 'monitors.baseline.empty'
  | 'monitors.baseline.limited'
  | 'monitors.developments.empty';

export function developmentEmptyI18nKey(
  baselineStatus?: string | null,
): DevelopmentEmptyI18nKey {
  if (baselineStatus === 'pending' || baselineStatus === 'catching_up') return 'monitors.baseline.pending';
  if (baselineStatus === 'empty') return 'monitors.baseline.empty';
  if (baselineStatus === 'limited') return 'monitors.baseline.limited';
  return 'monitors.developments.empty';
}

export type DevelopmentEmptyHintI18nKey =
  | 'monitors.baseline.emptyHint'
  | 'monitors.baseline.limitedHint'
  | 'monitors.baseline.catchingUp'
  | 'monitors.developments.emptyHint';

export function developmentEmptyHintI18nKey(
  baselineStatus?: string | null,
): DevelopmentEmptyHintI18nKey | null {
  if (baselineStatus === 'empty') return 'monitors.baseline.emptyHint';
  if (baselineStatus === 'limited') return 'monitors.baseline.limitedHint';
  if (baselineStatus === 'pending' || baselineStatus === 'catching_up') return 'monitors.baseline.catchingUp';
  return 'monitors.developments.emptyHint';
}

/** Cold start still backfilling historical developments (first batch is not the full latest picture) */
export function isBaselineCatchingUp(baselineStatus?: string | null): boolean {
  return baselineStatus === 'pending' || baselineStatus === 'catching_up' || baselineStatus === 'limited';
}

/** Heavy post-describe phase (indexing, backfill, bootstrap, etc.) */
export function isPastDescribeStep(step: MonitorCreateStepId | string): boolean {
  if (step === 'done') return true;
  return monitorCreateStepIndex(step) > monitorCreateStepIndex('describe');
}

/** Monitor list/card lifecycle (aligned with backend createStatus) */
export function getMonitorListLifecycle(m: {
  createStatus?: string | null;
}): MonitorListLifecycle {
  if (m.createStatus === 'failed') return 'failed';
  if (m.createStatus === 'processing') return 'creating';
  return 'ready';
}

export function monitorCreateStepIndex(step: string): number {
  const i = MONITOR_CREATE_STEPS.indexOf(step as (typeof MONITOR_CREATE_STEPS)[number]);
  return i >= 0 ? i : MONITOR_CREATE_STEPS.length;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function pollUntil<T>(
  fn: () => Promise<T>,
  shouldStop: (value: T) => boolean,
  opts: { intervalMs?: number; deadlineMs?: number; isAlive?: () => boolean },
): Promise<T | null> {
  const interval = opts.intervalMs ?? 1000;
  const deadline = Date.now() + (opts.deadlineMs ?? 120_000);
  let last: T | null = null;
  while (Date.now() < deadline) {
    if (opts.isAlive && !opts.isAlive()) return last;
    last = await fn();
    if (shouldStop(last)) return last;
    await sleep(interval);
  }
  return last;
}

/** Whether intel page blocks main content until create/bootstrap finishes */
export function isMonitorIntelBlocking(opts: {
  createStatus?: string | null;
  intelligenceReady?: boolean | null;
}): boolean {
  if (opts.createStatus === 'processing') return true;
  if (opts.intelligenceReady === false) return true;
  return false;
}

/** Whether intel page still needs aggressive polling (creating / intel not ready) */
export function shouldPollMonitorIntel(opts: {
  createStatus?: string | null;
  intelligenceReady?: boolean | null;
}): boolean {
  return isMonitorIntelBlocking(opts);
}

const MONITOR_CREATE_ERROR_KEYS: Record<string, 'monitors.topicNotMeaningful' | 'monitors.createFailed'> = {
  topic_not_meaningful: 'monitors.topicNotMeaningful',
};

/** Map backend createError codes to frontend i18n keys */
export function mapMonitorCreateError(code: string | null | undefined): string {
  if (!code) return 'monitors.createFailed';
  const mapped = MONITOR_CREATE_ERROR_KEYS[code];
  if (mapped) return mapped;
  if (code.startsWith('monitor_')) return 'monitors.createFailed';
  return 'monitors.createFailed';
}
