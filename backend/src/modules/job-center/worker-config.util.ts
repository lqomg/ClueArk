import type { PlatformSettings } from '../system-settings/system-settings.types';
import {
  resolveCoverageHealthCron,
  resolveCrawlSocialCron,
  resolveFeedReconcileCron,
  resolveSourcePollCron,
} from './job-cron-config.util';

export const CRON_SOURCE_POLL = 'clueark-source-poll';
export const CRON_CRAWL_SOCIAL = 'clueark-crawl-social';
export const CRON_FEED_RECONCILE = 'clueark-feed-reconcile';
export const CRON_COVERAGE_HEALTH = 'clueark-coverage-health';

export type WorkerCronSpec = {
  name: string;
  expression: string;
};

export function buildWorkerCronSpecs(settings: PlatformSettings): WorkerCronSpec[] {
  const w = settings.worker;
  return [
    { name: CRON_SOURCE_POLL, expression: resolveSourcePollCron(w.ticks.sourcePollSec) },
    { name: CRON_CRAWL_SOCIAL, expression: resolveCrawlSocialCron(w.ticks.crawlSocialSec) },
    {
      name: CRON_FEED_RECONCILE,
      expression: resolveFeedReconcileCron(w.crons.reconcile),
    },
    {
      name: CRON_COVERAGE_HEALTH,
      expression: resolveCoverageHealthCron(w.crons.coverageHealth),
    },
  ];
}

export function workerSchedulerFingerprint(settings: PlatformSettings): string {
  const w = settings.worker;
  return JSON.stringify({ ticks: w.ticks, crons: w.crons });
}

export function workerQueueFingerprint(settings: PlatformSettings): string {
  return JSON.stringify(settings.worker.queues);
}
