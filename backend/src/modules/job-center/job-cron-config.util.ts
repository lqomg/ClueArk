import { CronJob } from 'cron';

export const DEFAULT_SOURCE_POLL_TICK_SEC = 60;
export const DEFAULT_CRAWL_SOCIAL_TICK_SEC = 60;
/** Reconcile job: backfill missing embeddings; default top of hour */
export const DEFAULT_FEED_RECONCILE_CRON = '0 * * * *';
/** Coverage health scan: mark idle weak / enqueue repair; default every 6h */
export const DEFAULT_COVERAGE_HEALTH_CRON = '0 */6 * * *';
/** Default enqueue cap per round (matches manual enrich-pending default) */
export const DEFAULT_FEED_ENRICH_CATCHUP_BATCH_LIMIT = 100;

export function clampSchedulerTickSec(raw: unknown, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(300, Math.max(5, Math.floor(n)));
}

/** 6-field cron (with seconds) for source / crawler due scan tick */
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
