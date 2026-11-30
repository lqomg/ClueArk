import { CronJob } from 'cron';

export const DEFAULT_SOURCE_POLL_TICK_SEC = 60;
export const DEFAULT_CRAWL_SOCIAL_TICK_SEC = 60;
/** 对账任务：补漏 embedding，默认每小时整点 */
export const DEFAULT_FEED_RECONCILE_CRON = '0 * * * *';
/** 覆盖健康扫描：空转专题标 weak / 入队 repair，默认每 6 小时 */
export const DEFAULT_COVERAGE_HEALTH_CRON = '0 */6 * * *';
/** 每轮入队默认上限（与手动 enrich-pending 默认一致） */
export const DEFAULT_FEED_ENRICH_CATCHUP_BATCH_LIMIT = 100;

export function clampSchedulerTickSec(raw: unknown, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(300, Math.max(5, Math.floor(n)));
}

/** 6 段 cron（含秒），用于信源 / 爬虫到期扫描 tick */
export function schedulerTickCronExpression(tickSec: number): string {
  return `*/${tickSec} * * * * *`;
}

export function resolveSourcePollCron(tickSec: unknown): string {
  const tick = clampSchedulerTickSec(tickSec, DEFAULT_SOURCE_POLL_TICK_SEC);
  return schedulerTickCronExpression(tick);
}

export function resolveCrawlSocialCron(tickSec: unknown): string {
  const tick = clampSchedulerTickSec(tickSec, DEFAULT_CRAWL_SOCIAL_TICK_SEC);
  return schedulerTickCronExpression(tick);
}

export function resolveCronExpression(raw: unknown, fallback: string): string {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed) return fallback;
  try {
    new CronJob(trimmed, () => undefined, null, false);
    return trimmed;
  } catch {
    return fallback;
  }
}

export function resolveFeedReconcileCron(cron: unknown): string {
  return resolveCronExpression(cron, DEFAULT_FEED_RECONCILE_CRON);
}

export function resolveCoverageHealthCron(cron: unknown): string {
  return resolveCronExpression(cron, DEFAULT_COVERAGE_HEALTH_CRON);
}
