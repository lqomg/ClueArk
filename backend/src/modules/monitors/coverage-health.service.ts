import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { LoggerService } from '../logger';
import { GateDecisionService } from '../intel-agent/alert/gate-decision.service';
import { DevelopmentsService } from '../intel-agent/developments/developments.service';
import { JobSchedulerService } from '../job-center/job-scheduler.service';
import { SystemSettingsService } from '../system-settings/system-settings.service';
import { Monitor, MonitorDocument, type MonitorCreateHint } from './schemas/monitor.schema';

function notDeletedFilter(): Record<string, unknown> {
  return { $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }] };
}

const MIN_AGE_HOURS = 12;
const MIN_GATE_TOTAL = 20;
const REPAIR_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
const SCAN_BATCH = 80;

@Injectable()
export class CoverageHealthService {
  private readonly logger: LoggerService;
  private scanning = false;

  constructor(
    @InjectModel(Monitor.name) private readonly monitorModel: Model<MonitorDocument>,
    private readonly developments: DevelopmentsService,
    private readonly gateDecisions: GateDecisionService,
    private readonly scheduler: JobSchedulerService,
    private readonly systemSettings: SystemSettingsService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(CoverageHealthService.name);
  }

  isEnabled(): boolean {
    return this.systemSettings.getCached().worker.coverageHealthEnabled !== false;
  }

  /** Cron entry: scan idle/cold-fail monitors, mark weak and enqueue limited repair */
  async runCoverageHealthTick(): Promise<{ scanned: number; markedWeak: number; enqueued: number }> {
    if (this.scanning) return { scanned: 0, markedWeak: 0, enqueued: 0 };
    if (!this.isEnabled()) return { scanned: 0, markedWeak: 0, enqueued: 0 };
    this.scanning = true;
    try {
      return await this.scanAndMark();
    } finally {
      this.scanning = false;
    }
  }

  async scanAndMark(): Promise<{ scanned: number; markedWeak: number; enqueued: number }> {
    const cutoff = new Date(Date.now() - MIN_AGE_HOURS * 3600_000);
    const candidates = await this.monitorModel
      .find({
        ...notDeletedFilter(),
        isOfficial: { $ne: true },
        createdAt: { $lte: cutoff },
        $or: [
          { sourceCoverageStatus: { $ne: 'weak' } },
          { createHints: { $nin: ['coverage_weak'] } },
          { coverageRepairAt: null },
          { coverageRepairAt: { $lte: new Date(Date.now() - REPAIR_COOLDOWN_MS) } },
        ],
      })
      .select({
        _id: 1,
        sourceIds: 1,
        baselineStatus: 1,
        sourceCoverageStatus: 1,
        coverageRepairAt: 1,
        createdAt: 1,
      })
      .sort({ updatedAt: 1 })
      .limit(SCAN_BATCH)
      .lean()
      .exec();

    let markedWeak = 0;
    let enqueued = 0;
    for (const mon of candidates) {
      const monitorId = String(mon._id);
      const developmentCount = await this.developments.countForMonitor(monitorId);
      if (developmentCount > 0) continue;

      const ageHours =
        mon.createdAt instanceof Date
          ? (Date.now() - mon.createdAt.getTime()) / 3600000
          : MIN_AGE_HOURS;
      if (ageHours < MIN_AGE_HOURS) continue;

      const baseline = String(mon.baselineStatus ?? '');
      const coldFail = baseline === 'empty' || baseline === 'limited';

      // All-time gate stats (~1y window, enough for zombie definition)
      const gate = await this.gateDecisions.countByAction(monitorId, 24 * 365);
      const zombie = gate.total >= MIN_GATE_TOTAL && gate.wake === 0;

      if (!zombie && !coldFail) continue;

      await this.monitorModel
        .updateOne(
          { _id: mon._id, ...notDeletedFilter() },
          {
            $set: { sourceCoverageStatus: 'weak' },
            $addToSet: { createHints: 'coverage_weak' satisfies MonitorCreateHint },
          },
        )
        .exec();
      markedWeak += 1;

      const lastRepair =
        mon.coverageRepairAt instanceof Date ? mon.coverageRepairAt.getTime() : 0;
      if (Date.now() - lastRepair < REPAIR_COOLDOWN_MS) continue;

      const result = await this.scheduler.enqueue({
        type: 'monitor_coverage_repair',
        trigger: 'cron',
        payload: { monitorId },
        dedupeKey: `coverage_repair:${monitorId}`,
      });
      if (!result.skipped) enqueued += 1;
    }

    if (markedWeak || enqueued) {
      this.logger.log(
        `event=coverage_health_tick scanned=${candidates.length} markedWeak=${markedWeak} enqueued=${enqueued}`,
      );
    }
    return { scanned: candidates.length, markedWeak, enqueued };
  }
}
