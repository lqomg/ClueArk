import { Injectable, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { SystemSettingsService } from '../system-settings/system-settings.service';
import { LoggerService } from '../logger';
import {
  workerQueueFingerprint,
  workerSchedulerFingerprint,
} from './worker-config.util';
import { JobTickScheduler } from './job-tick.scheduler';
import { JobProcessorsService } from './job-processors.service';

/** Worker config hot-reload interval (seconds); not in platform settings */
export const WORKER_RELOAD_INTERVAL_SEC = 10;

@Injectable()
export class WorkerRuntimeCoordinator implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger: LoggerService;
  private timer: NodeJS.Timeout | null = null;
  private lastVersion = 0;
  private lastSchedulerFp = '';
  private lastQueueFp = '';

  constructor(
    private readonly systemSettings: SystemSettingsService,
    private readonly tickScheduler: JobTickScheduler,
    private readonly processors: JobProcessorsService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(WorkerRuntimeCoordinator.name);
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.systemSettings.get();
    const settings = this.systemSettings.getCached();
    this.lastVersion = this.systemSettings.getCachedVersion();
    this.lastSchedulerFp = workerSchedulerFingerprint(settings);
    this.lastQueueFp = workerQueueFingerprint(settings);
    this.schedulePoll();
    this.logger.log(
      `event=worker_runtime_ready version=${this.lastVersion} reloadIntervalSec=${WORKER_RELOAD_INTERVAL_SEC}`,
    );
  }

  onApplicationShutdown(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private schedulePoll(): void {
    if (this.timer) {
      clearInterval(this.timer);
    }
    this.timer = setInterval(() => void this.poll(), WORKER_RELOAD_INTERVAL_SEC * 1000);
  }

  private async poll(): Promise<void> {
    try {
      await this.systemSettings.refreshCache();
      const version = this.systemSettings.getCachedVersion();
      const settings = this.systemSettings.getCached();
      const schedulerFp = workerSchedulerFingerprint(settings);
      const queueFp = workerQueueFingerprint(settings);

      if (
        version === this.lastVersion &&
        schedulerFp === this.lastSchedulerFp &&
        queueFp === this.lastQueueFp
      ) {
        return;
      }

      const prevSchedulerFp = this.lastSchedulerFp;
      const prevQueueFp = this.lastQueueFp;
      this.lastVersion = version;
      this.lastSchedulerFp = schedulerFp;
      this.lastQueueFp = queueFp;

      if (schedulerFp !== prevSchedulerFp) {
        this.tickScheduler.reloadCronJobs();
        this.logger.log(`event=worker_runtime_reloaded kind=scheduler version=${version}`);
      }

      if (queueFp !== prevQueueFp) {
        await this.processors.applyQueueConcurrency();
        this.logger.log(`event=worker_runtime_reloaded kind=queues version=${version}`);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.error(`event=worker_runtime_poll_failed err=${msg}`, e instanceof Error ? e.stack : undefined);
    }
  }
}
