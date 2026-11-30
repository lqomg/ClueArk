import { resolveAppDefaultLocale } from '../../common/utils/locale.utils';
import {
  DEFAULT_SOURCE_POLL_TICK_SEC,
  DEFAULT_CRAWL_SOCIAL_TICK_SEC,
  DEFAULT_COVERAGE_HEALTH_CRON,
  DEFAULT_FEED_RECONCILE_CRON,
  resolveCronExpression,
} from '../job-center/job-cron-config.util';
import type { PlatformSettings, ResolvedClusterParams } from './system-settings.types';

export const SYSTEM_SETTINGS_KEY = 'platform';

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  cluster: {
    lookbackDays: 7,
    maxPairHours: 48,
    simTitle: 0.82,
    candidateCap: 300,
  },
  monitor: {
    defaultRecentHours: 2160,
    timelineCandidateCap: 3000,
    backfillHours: 720,
    defaultMinCosine: 0.46,
  },
  sourcePoll: {
    defaultSec: 240,
    unmonitoredDefaultSec: 86400,
  },
  app: {
    defaultTimezone: 'Asia/Shanghai',
    defaultLocale: 'en',
  },
  worker: {
    queues: {
      ingest: 5,
      pipeline: 5,
      intel: 6,
      localize: 2,
      push: 2,
      crawl: 1,
    },
    ticks: {
      sourcePollSec: DEFAULT_SOURCE_POLL_TICK_SEC,
      crawlSocialSec: DEFAULT_CRAWL_SOCIAL_TICK_SEC,
    },
    crons: {
      reconcile: DEFAULT_FEED_RECONCILE_CRON,
      coverageHealth: DEFAULT_COVERAGE_HEALTH_CRON,
    },
    coverageHealthEnabled: true,
  },
};

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

function clampFloat(raw: unknown, min: number, max: number, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function mergeBool(raw: unknown, fallback: boolean): boolean {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'string') {
    const v = raw.trim().toLowerCase();
    if (v === '1' || v === 'true' || v === 'yes') return true;
    if (v === '0' || v === 'false' || v === 'no') return false;
  }
  return fallback;
}

function mergeCron(raw: unknown, fallback: string): string {
  return resolveCronExpression(raw, fallback);
}

function mergeTimezone(raw: unknown, fallback: string): string {
  const t = typeof raw === 'string' ? raw.trim() : '';
  return t.length >= 3 && t.length <= 64 ? t : fallback;
}

/** Normalize partial/DB docs to valid PlatformSettings (drop unknown top-level keys) */
export function normalizePlatformSettings(
  partial: Partial<PlatformSettings> | null | undefined,
): PlatformSettings {
  const d = DEFAULT_PLATFORM_SETTINGS;
  const raw = (partial ?? {}) as Partial<PlatformSettings>;
  const cl = { ...d.cluster, ...raw.cluster };
  const mon = { ...d.monitor, ...raw.monitor };
  const sp = { ...d.sourcePoll, ...raw.sourcePoll };
  const app = { ...d.app, ...raw.app };
  const wk = { ...d.worker, ...raw.worker };
  const queues = { ...d.worker.queues, ...wk.queues };
  const ticks = { ...d.worker.ticks, ...wk.ticks };
  const crons = { ...d.worker.crons, ...wk.crons };
  return {
    cluster: {
      lookbackDays: clampInt(cl.lookbackDays, 1, 30, d.cluster.lookbackDays),
      maxPairHours: clampInt(cl.maxPairHours, 1, 168, d.cluster.maxPairHours),
      simTitle: clampFloat(cl.simTitle, 0.5, 0.999, d.cluster.simTitle),
      candidateCap: clampInt(cl.candidateCap, 50, 2000, d.cluster.candidateCap),
    },
    monitor: {
      defaultRecentHours: clampInt(mon.defaultRecentHours, 1, 2160, d.monitor.defaultRecentHours),
      timelineCandidateCap: clampInt(
        mon.timelineCandidateCap,
        100,
        20000,
        d.monitor.timelineCandidateCap,
      ),
      backfillHours: clampInt(mon.backfillHours, 1, 2160, d.monitor.backfillHours),
      defaultMinCosine: clampFloat(mon.defaultMinCosine, 0, 1, d.monitor.defaultMinCosine),
    },
    sourcePoll: {
      defaultSec: clampInt(sp.defaultSec, 60, 86400, d.sourcePoll.defaultSec),
      unmonitoredDefaultSec: clampInt(
        sp.unmonitoredDefaultSec,
        60,
        86400,
        d.sourcePoll.unmonitoredDefaultSec,
      ),
    },
    app: {
      defaultTimezone: mergeTimezone(app.defaultTimezone, d.app.defaultTimezone),
      defaultLocale: resolveAppDefaultLocale(
        typeof app.defaultLocale === 'string' ? app.defaultLocale : d.app.defaultLocale,
      ),
    },
    worker: {
      queues: {
        ingest: clampInt(queues.ingest, 1, 20, d.worker.queues.ingest),
        pipeline: clampInt(queues.pipeline, 1, 20, d.worker.queues.pipeline),
        intel: clampInt(queues.intel, 1, 20, d.worker.queues.intel),
        localize: clampInt(queues.localize, 1, 5, d.worker.queues.localize),
        push: clampInt(queues.push, 1, 20, d.worker.queues.push),
        crawl: clampInt(queues.crawl, 1, 10, d.worker.queues.crawl),
      },
      ticks: {
        sourcePollSec: clampInt(ticks.sourcePollSec, 5, 300, d.worker.ticks.sourcePollSec),
        crawlSocialSec: clampInt(ticks.crawlSocialSec, 5, 300, d.worker.ticks.crawlSocialSec),
      },
      crons: {
        reconcile: mergeCron(crons.reconcile, d.worker.crons.reconcile),
        coverageHealth: mergeCron(crons.coverageHealth, d.worker.crons.coverageHealth),
      },
      coverageHealthEnabled: mergeBool(wk.coverageHealthEnabled, d.worker.coverageHealthEnabled),
    },
  };
}

export function toResolvedClusterParams(settings: PlatformSettings): ResolvedClusterParams {
  const cl = settings.cluster;
  return {
    lookbackDays: cl.lookbackDays,
    maxPairHours: cl.maxPairHours,
    simTitle: cl.simTitle,
  };
}
