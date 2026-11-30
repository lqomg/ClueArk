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
  /** 覆盖健康扫描 cron（空转标 weak / 入队 repair） */
  coverageHealth: string;
};

/** Worker 运行时配置（Cron、tick、队列并发） */
export type WorkerSettings = {
  queues: WorkerQueueConcurrency;
  ticks: WorkerSchedulerTicks;
  crons: WorkerSchedulerCrons;
  /** 覆盖健康 Cron 总开关；false 时 tick 直接跳过 */
  coverageHealthEnabled: boolean;
};

/**
 * 平台单例调参（Mongo system_settings.settings，key=platform）。
 * LLM / Twidata / 衡联网密钥与路由一律走环境变量，不在此落库。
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
    /** 绑源激活 / reindex / rematch 时回填 pipeline 的历史小时数 */
    backfillHours: number;
    /** 衡新建专题写入的默认 minCosine（0～1） */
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
