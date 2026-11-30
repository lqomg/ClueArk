export type DevelopmentEvent = 'created' | 'updated';

export type WakeNotifyPolicy = 'all' | 'important' | 'off';

export type WakeNotifyPlanInput = {
  created: boolean;
  textChanged: boolean;
  /** 专题提醒策略；缺省 important。 */
  notifyPolicy?: WakeNotifyPolicy | string | null;
  /** 进展 severity；important 下只有 high/critical 的旧卡更新会提醒 */
  severity?: string | null;
  /**
   * 官方订阅者打开后，非高严重程度的实质更新也进铃铛并推送。
   * 自有监控不传，只由 notifyPolicy 决定。
   */
  includeRoutineUpdates?: boolean;
};

export type WakeNotifyPlan = {
  createInbox: boolean;
  enqueuePush: boolean;
  /** 进铃铛时的进展语义；不建铃铛则为 null */
  developmentEvent: DevelopmentEvent | null;
};

/** 文档缺字段 / 非 true 一律视为关。 */
export function isPushOnDevelopmentUpdateEnabled(value: unknown): boolean {
  return value === true;
}

/** 邮件通道同样默认关（opt-in）。 */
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
 * wake 后站内通知与系统推送走同一条规则。
 * - all：新进展和实质更新都提醒并推送
 * - important：新进展提醒并推送；旧卡实质更新仅 high/critical
 * - off：不提醒、不推送
 * includeRoutineUpdates 只给官方订阅者，用来覆盖 important 对普通更新的过滤。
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
