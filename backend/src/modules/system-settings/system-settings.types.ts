export type WorkerQueueConcurrency = {
  ingest: number;
  pipeline: number;
  intel: number;
  localize: number;
  push: number;
  crawl: number;
};

export type WorkerSchedulerTicks = {
  sourcePollSec: number;
  crawlSocialSec: number;
};

export type WorkerSchedulerCrons = {
  reconcile: string;
  /** Coverage health scan cron (idle → weak / enqueue repair) */
  coverageHealth: string;
};

/** Worker runtime config (cron, tick, queue concurrency) */
export type WorkerSettings = {
  queues: WorkerQueueConcurrency;
  ticks: WorkerSchedulerTicks;
  crons: WorkerSchedulerCrons;
  /** Coverage health cron master switch; false skips tick */
  coverageHealthEnabled: boolean;
};

/**
 * Platform singleton settings (Mongo system_settings.settings, key=platform).
 * LLM / Twidata / Heng web keys and routing stay in env—not stored here.
 */
export type PlatformSettings = {
  cluster: {
    lookbackDays: number;
    maxPairHours: number;
    simTitle: number;
    candidateCap: number;
  };
  monitor: {
    defaultRecentHours: number;
    timelineCandidateCap: number;
    /** Historical hours backfilled on bind-source / reindex / rematch */
    backfillHours: number;
    /** Default minCosine (0–1) for Heng-created monitors */
    defaultMinCosine: number;
  };
  sourcePoll: {
    defaultSec: number;
    unmonitoredDefaultSec: number;
  };
  app: {
    defaultTimezone: string;
    defaultLocale: string;
  };
  worker: WorkerSettings;
};

export type ResolvedClusterParams = {
  lookbackDays: number;
  maxPairHours: number;
  simTitle: number;
};

export type SystemSettingsAdminView = {
  key: string;
  version: number;
  settings: PlatformSettings;
  updatedAt?: Date;
};
