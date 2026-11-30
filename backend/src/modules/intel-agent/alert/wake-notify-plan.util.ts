export type DevelopmentEvent = 'created' | 'updated';

export type WakeNotifyPolicy = 'all' | 'important' | 'off';

export type WakeNotifyPlanInput = {
  created: boolean;
  textChanged: boolean;
  /** Monitor notify policy; default important. */
  notifyPolicy?: WakeNotifyPolicy | string | null;
  /** Development severity; under important only high/critical old-card updates notify */
  severity?: string | null;
  /**
   * When official subscribers opt in, substantive non-high updates also hit inbox + push.
   * Owned monitors omit this; notifyPolicy alone applies.
   */
  includeRoutineUpdates?: boolean;
};

export type WakeNotifyPlan = {
  createInbox: boolean;
  enqueuePush: boolean;
  /** Development semantics when entering inbox; null if no inbox row */
  developmentEvent: DevelopmentEvent | null;
};

/** Missing field or non-true → treated as off. */
export function isPushOnDevelopmentUpdateEnabled(value: unknown): boolean {
  return value === true;
}

/** Email channel also defaults off (opt-in). */
export function isEmailOnDevelopmentUpdateEnabled(value: unknown): boolean {
  return value === true;
}

function normalizePolicy(raw: unknown): WakeNotifyPolicy {
  const v = String(raw ?? '').trim();
  if (v === 'all' || v === 'important') return v;
  if (v === 'off') return 'off';
  return 'important';
}

function isImportantSeverity(severity: unknown): boolean {
  const v = String(severity ?? '').trim().toLowerCase();
  return v === 'high' || v === 'critical';
}

const NONE: WakeNotifyPlan = { createInbox: false, enqueuePush: false, developmentEvent: null };

/**
 * Post-wake inbox and system push share one rule.
 * - all: new developments and substantive updates notify + push
 * - important: new devs notify + push; old-card substantive updates only high/critical
 * - off: no notify, no push
 * includeRoutineUpdates is for official subscribers; overrides important filter on routine updates.
 */
export function resolveWakeNotifyPlan(input: WakeNotifyPlanInput): WakeNotifyPlan {
  const policy = normalizePolicy(input.notifyPolicy);
  const material = Boolean(input.created || input.textChanged);
  if (!material || policy === 'off') return NONE;

  const routineUpdate = !input.created && input.textChanged && input.includeRoutineUpdates === true;
  const importantUpdate = !input.created && isImportantSeverity(input.severity);
  if (policy === 'important' && !input.created && !importantUpdate && !routineUpdate) {
    return NONE;
  }

  return {
    createInbox: true,
    enqueuePush: true,
    developmentEvent: input.created ? 'created' : 'updated',
  };
}