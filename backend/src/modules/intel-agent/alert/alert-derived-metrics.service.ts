import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { MonitorAlert, MonitorAlertDocument } from './schemas/monitor-alert.schema';
import { FeedItem, FeedItemDocument } from '../../feed-items/schemas/feed-item.schema';
import {
  MonitorDevelopment,
  MonitorDevelopmentDocument,
} from '../developments/schemas/monitor-development.schema';
import { heatIndexFromSignals } from '../../monitors/monitor-intelligence.util';
import { dateKeyInTimeZone, sevenDayTrendDateKeys } from '../../../common/utils/timezone.utils';
import { normalizeMinCosine } from '../../monitors/monitor-match.util';

export type AlertSnapshotMetrics = {
  heatIndex: number;
  newLast24h: number;
  totalInWindow: number;
  lastActivityAt: string | null;
  trend: { date: string; count: number }[];
};

export type AlertEvidenceScoredRow = {
  doc: Record<string, unknown>;
  score: number;
  alertId: string;
  timelineAtMs: number;
};

@Injectable()
export class AlertDerivedMetricsService {
  constructor(
    @InjectModel(MonitorAlert.name) private readonly alertModel: Model<MonitorAlertDocument>,
    @InjectModel(FeedItem.name) private readonly feedItemModel: Model<FeedItemDocument>,
    @InjectModel(MonitorDevelopment.name)
    private readonly developmentModel: Model<MonitorDevelopmentDocument>,
  ) {}

  async listAlertsInWindow(
    monitorId: string,
    periodStartMs: number,
    periodEndMs: number,
    /** Canonical owner userId for official monitor metrics; omit to skip filtering */
    userId?: string | null,
  ): Promise<Array<Record<string, unknown>>> {
    if (!Types.ObjectId.isValid(monitorId)) return [];
    const filter: Record<string, unknown> = {
      monitorId: new Types.ObjectId(monitorId),
      publishedAt: {
        $gte: new Date(periodStartMs),
        $lte: new Date(periodEndMs),
      },
    };
    if (userId && Types.ObjectId.isValid(userId)) {
      filter.userId = new Types.ObjectId(userId);
    }
    return this.alertModel
      .find(filter)
      .sort({ publishedAt: -1 })
      .lean()
      .exec() as Promise<Array<Record<string, unknown>>>;
  }

  /** Development count within the time window (by timelineAt); aligned with DevelopmentsService.countInWindow semantics */
  async countDevelopmentsInWindow(monitorId: string, recentHours: number): Promise<number> {
    if (!Types.ObjectId.isValid(monitorId) || !(recentHours > 0)) return 0;
    const nowMs = Date.now();
    return this.countDevelopmentsBetween(
      monitorId,
      nowMs - recentHours * 3600_000,
      nowMs,
    );
  }

  async countDevelopmentsBetween(
    monitorId: string,
    periodStartMs: number,
    periodEndMs: number,
  ): Promise<number> {
    if (!Types.ObjectId.isValid(monitorId) || !(periodEndMs > periodStartMs)) return 0;
    return this.developmentModel
      .countDocuments({
        monitorId: new Types.ObjectId(monitorId),
        timelineAt: {
          $gte: new Date(periodStartMs),
          $lte: new Date(periodEndMs),
        },
      })
      .exec();
  }

  /**
   * Latest development moment within the time window (by monitorId, not by userId).
   * The owner side may have no Alert after official promotion; developments can still serve as a lastActivityAt safety net.
   */
  async latestDevelopmentActivityMs(
    monitorId: string,
    periodStartMs: number,
    periodEndMs: number,
  ): Promise<number> {
    if (!Types.ObjectId.isValid(monitorId) || !(periodEndMs > periodStartMs)) return 0;
    const since = new Date(periodStartMs);
    const until = new Date(periodEndMs);
    const row = await this.developmentModel
      .findOne({
        monitorId: new Types.ObjectId(monitorId),
        $or: [
          { timelineAt: { $gte: since, $lte: until } },
          { occurredAt: { $gte: since, $lte: until } },
        ],
      })
      .sort({ timelineAt: -1 })
      .select({ timelineAt: 1, occurredAt: 1 })
      .lean()
      .exec();
    if (!row) return 0;
    if (row.timelineAt instanceof Date) return row.timelineAt.getTime();
    if (row.occurredAt instanceof Date) return row.occurredAt.getTime();
    return 0;
  }

  computeMetricsFromAlerts(
    alerts: Array<Record<string, unknown>>,
    viewerTimeZone: string,
    _boundSourceCount: number,
    nowMs: number,
    developmentCount = 0,
    /** Fallback when the owner Alert is empty (e.g. developments.timelineAt after official promotion) */
    activityFallbackMs = 0,
  ): AlertSnapshotMetrics {
    const totalInWindow = alerts.length;
    const day24 = nowMs - 24 * 3600_000;
    let newLast24h = 0;
    let lastActivityMs = 0;
    let urgencySum = 0;
    let urgencyN = 0;
    const hitSources = new Set<string>();
    const byDay = new Map<string, number>();
    for (const a of alerts) {
      const t = a.publishedAt ? new Date(a.publishedAt as Date).getTime() : 0;
      if (!t) continue;
      if (t >= day24) newLast24h += 1;
      if (t > lastActivityMs) lastActivityMs = t;
      const key = dateKeyInTimeZone(new Date(t), viewerTimeZone);
      byDay.set(key, (byDay.get(key) ?? 0) + 1);
      const sid = a.sourceId != null ? String(a.sourceId) : '';
      if (sid) hitSources.add(sid);
      const urgency = a.urgencyScore;
      if (typeof urgency === 'number' && Number.isFinite(urgency)) {
        urgencySum += urgency;
        urgencyN += 1;
      }
    }
    if (
      activityFallbackMs > lastActivityMs &&
      Number.isFinite(activityFallbackMs) &&
      activityFallbackMs > 0
    ) {
      lastActivityMs = activityFallbackMs;
    }
    const trendKeys = sevenDayTrendDateKeys(new Date(nowMs), viewerTimeZone);
    const trend = trendKeys.map((date) => ({ date, count: byDay.get(date) ?? 0 }));
    const count7d = trend.reduce((sum, row) => sum + row.count, 0);
    const heatIndex = heatIndexFromSignals(
      newLast24h,
      count7d,
      urgencyN > 0 ? urgencySum / urgencyN : 0,
      hitSources.size,
      developmentCount,
    );
    return {
      heatIndex,
      newLast24h,
      totalInWindow,
      lastActivityAt: lastActivityMs > 0 ? new Date(lastActivityMs).toISOString() : null,
      trend,
    };
  }

  async collectEvidenceScored(
    monitorId: string,
    periodStartMs: number,
    periodEndMs: number,
    minCosine: unknown,
    userId?: string | null,
  ): Promise<{ scored: AlertEvidenceScoredRow[]; minSim: number }> {
    const minSim = normalizeMinCosine(minCosine);
    const alerts = await this.listAlertsInWindow(monitorId, periodStartMs, periodEndMs, userId);
    if (alerts.length) {
      const feedIds = [
        ...new Set(
          alerts
            .map((a) => String(a.feedItemId ?? ''))
            .filter((id) => Types.ObjectId.isValid(id)),
        ),
      ];
      const items = feedIds.length
        ? await this.feedItemModel
            .find({ _id: { $in: feedIds.map((id) => new Types.ObjectId(id)) } })
            .lean()
            .exec()
        : [];
      const itemById = new Map(items.map((it) => [String(it._id), it as unknown as Record<string, unknown>]));

      const scored: AlertEvidenceScoredRow[] = [];
      for (const a of alerts) {
        const feedItemId = String(a.feedItemId ?? '');
        const doc = itemById.get(feedItemId);
        if (!doc) continue;
        const timelineAtMs = a.publishedAt ? new Date(a.publishedAt as Date).getTime() : Date.now();
        scored.push({
          doc,
          score: minSim,
          alertId: String(a._id ?? ''),
          timelineAtMs,
        });
      }
      if (scored.length) return { scored, minSim };
    }

    // Fallback to recent-window developments as primary evidence when there is no Alert (cold start baseline development)
    const fromDev = await this.collectDevelopmentEvidenceScored(
      monitorId,
      periodStartMs,
      periodEndMs,
      minSim,
    );
    return { scored: fromDev, minSim };
  }

  /** Brief / empty Alert window: use development evidence entries as scored rows */
  async collectDevelopmentEvidenceScored(
    monitorId: string,
    periodStartMs: number,
    periodEndMs: number,
    minSim: number,
  ): Promise<AlertEvidenceScoredRow[]> {
    if (!Types.ObjectId.isValid(monitorId)) return [];
    const since = new Date(periodStartMs);
    const until = new Date(periodEndMs);
    const devs = await this.developmentModel
      .find({
        monitorId: new Types.ObjectId(monitorId),
        $or: [
          { timelineAt: { $gte: since, $lte: until } },
          { occurredAt: { $gte: since, $lte: until } },
        ],
      })
      .sort({ timelineAt: -1 })
      .limit(40)
      .select({ primaryEvidenceItemId: 1, evidenceItemIds: 1, timelineAt: 1, occurredAt: 1 })
      .lean()
      .exec();

    const feedIds: string[] = [];
    const timelineByFeed = new Map<string, number>();
    for (const d of devs) {
      const primary = d.primaryEvidenceItemId ? String(d.primaryEvidenceItemId) : '';
      const firstEv =
        Array.isArray(d.evidenceItemIds) && d.evidenceItemIds[0]
          ? String(d.evidenceItemIds[0])
          : '';
      const fid = Types.ObjectId.isValid(primary)
        ? primary
        : Types.ObjectId.isValid(firstEv)
          ? firstEv
          : '';
      if (!fid) continue;
      if (!timelineByFeed.has(fid)) {
        feedIds.push(fid);
        const t =
          d.timelineAt instanceof Date
            ? d.timelineAt.getTime()
            : d.occurredAt instanceof Date
              ? d.occurredAt.getTime()
              : Date.now();
        timelineByFeed.set(fid, t);
      }
    }
    if (feedIds.length === 0) return [];

    const items = await this.feedItemModel
      .find({ _id: { $in: feedIds.map((id) => new Types.ObjectId(id)) } })
      .lean()
      .exec();
    const itemById = new Map(items.map((it) => [String(it._id), it as unknown as Record<string, unknown>]));

    const scored: AlertEvidenceScoredRow[] = [];
    for (const fid of feedIds) {
      const doc = itemById.get(fid);
      if (!doc) continue;
      scored.push({
        doc,
        score: minSim,
        alertId: '',
        timelineAtMs: timelineByFeed.get(fid) ?? Date.now(),
      });
    }
    return scored;
  }
}
