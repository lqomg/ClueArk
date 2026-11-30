export interface WorkerQueueConcurrency {
  ingest: number;
  pipeline: number;
  intel: number;
  localize: number;
  push: number;
  crawl: number;
}

export interface WorkerSchedulerTicks {
  sourcePollSec: number;
  crawlSocialSec: number;
}

export interface WorkerSchedulerCrons {
  reconcile: string;
  coverageHealth?: string;
}

export interface WorkerSettings {
  queues: WorkerQueueConcurrency;
  ticks: WorkerSchedulerTicks;
  crons: WorkerSchedulerCrons;
  coverageHealthEnabled?: boolean;
}

/** Platform tuning knobs (secrets, LLM, Twidata, Heng networking are backend env—not this API) */
export interface PlatformSettings {
  cluster: {
    lookbackDays: number;
    maxPairHours: number;
    simTitle: number;
    candidateCap: number;
  };
  monitor: {
    defaultRecentHours: number;
    timelineCandidateCap: number;
    backfillHours: number;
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
}

export interface SystemSettingsView {
  key: string;
  version: number;
  settings: PlatformSettings;
  updatedAt?: string;
}
