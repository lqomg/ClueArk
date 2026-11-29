/** 与后端 MonitorCreateStep 对齐（不含 done） */

/** 拿到 monitorId 后超过此时长仍未过 describe，则显示「稍后再看」 */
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

/** 进展空态文案：优先读冷启动 baselineStatus */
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

/** 冷启动仍在按时间补齐历史进展（首批不是最新全貌） */
export function isBaselineCatchingUp(baselineStatus?: string | null): boolean {
  return baselineStatus === 'pending' || baselineStatus === 'catching_up' || baselineStatus === 'limited';
}

/** 标题/描述生成完成后的重阶段（索引、回填、bootstrap 等） */
export function isPastDescribeStep(step: MonitorCreateStepId | string): boolean {
  if (step === 'done') return true;
  return monitorCreateStepIndex(step) > monitorCreateStepIndex('describe');
}

/** 监控列表/卡片上的生命周期态（与后端 createStatus 对齐） */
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

/** 研判页是否因创建/bootstrap 未完成而阻塞主内容 */
export function isMonitorIntelBlocking(opts: {
  createStatus?: string | null;
  intelligenceReady?: boolean | null;
}): boolean {
  if (opts.createStatus === 'processing') return true;
  if (opts.intelligenceReady === false) return true;
  return false;
}

/** 研判页是否仍需高频轮询（创建中 / 情报未就绪） */
export function shouldPollMonitorIntel(opts: {
  createStatus?: string | null;
  intelligenceReady?: boolean | null;
}): boolean {
  return isMonitorIntelBlocking(opts);
}

const MONITOR_CREATE_ERROR_KEYS: Record<string, 'monitors.topicNotMeaningful' | 'monitors.createFailed'> = {
  topic_not_meaningful: 'monitors.topicNotMeaningful',
};

/** 将后端 createError 码映射为前端 i18n 键 */
export function mapMonitorCreateError(code: string | null | undefined): string {
  if (!code) return 'monitors.createFailed';
  const mapped = MONITOR_CREATE_ERROR_KEYS[code];
  if (mapped) return mapped;
  if (code.startsWith('monitor_')) return 'monitors.createFailed';
  return 'monitors.createFailed';
}
