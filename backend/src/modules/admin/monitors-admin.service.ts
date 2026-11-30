import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Monitor, MonitorDocument } from '../monitors/schemas/monitor.schema';
import { UsersService } from '../users/users.service';
import { MonitorsService } from '../monitors/monitors.service';
import { SystemSettingsService } from '../system-settings/system-settings.service';
import {
  MonitorAlert,
  MonitorAlertDocument,
} from '../intel-agent/alert/schemas/monitor-alert.schema';
import {
  Notification,
  NotificationDocument,
} from '../intel-agent/notifications/schemas/notification.schema';
import { FeedItem, FeedItemDocument } from '../feed-items/schemas/feed-item.schema';
import { Source, SourceDocument } from '../sources/schemas/source.schema';
import { Job, JobDocument } from '../job-center/schemas/job.schema';
import { LlmCallLog, LlmCallLogDocument } from '../llm/schemas/llm-call-log.schema';
import { JobSchedulerService } from '../job-center/job-scheduler.service';
import {
  MonitorTuningService,
  type AdminMonitorTuningProfileDto,
  type MonitorTuningUpdateInput,
} from '../monitor-tuning/monitor-tuning.service';
import type { ListAdminMonitorsQueryDto } from './dto/list-admin-monitors.query.dto';
import { PatchMonitorSourcesDto } from '../monitors/dto/patch-monitor-sources.dto';
import { PatchMonitorTopicScopeDto } from '../monitors/dto/patch-monitor-topic-scope.dto';
import { normalizeMonitorSourceBindings, type MonitorSourceRole } from '../monitors/monitor-source-role';
import { normalizeTopicScope, type MonitorTopicScope } from '../monitors/topic-scope.util';
import { type MonitorSourceCoverageStatus } from '../monitors/monitor-source-coverage.util';
import { normalizeSourceCoverageStatusValue } from '../monitors/monitor.serialize';
import { MonitorSubscriptionsService } from '../monitor-subscriptions/monitor-subscriptions.service';
import { AlertDerivedMetricsService } from '../intel-agent/alert/alert-derived-metrics.service';
import { emptySevenDayTrend } from '../monitors/monitor-intelligence.util';

function notDeletedFilter(): Record<string, unknown> {
  return { $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }] };
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export type AdminMonitorOwner = {
  id: string;
  email: string;
  username: string;
};

export type AdminMonitorListItem = {
  id: string;
  title: string;
  topicPrompt: string;
  userId: string;
  owner: AdminMonitorOwner;
  sourceCount: number;
  sourceCoverageStatus: MonitorSourceCoverageStatus;
  createStatus: string;
  isOfficial: boolean;
  pausedAt: string | null;
  subscriberCount: number;
  createdAt: string;
  updatedAt: string;
};

export type AdminMonitorDetail = AdminMonitorListItem & {
  description: string;
  keywords: string[];
  entities: string[];
  sourceIds: string[];
  sourceBindings: { sourceId: string; role: MonitorSourceRole }[];
  minCosine: number;
  topicScope: MonitorTopicScope;
};

export type AdminMonitorOpsOverview = {
  monitorId: string;
  owner: AdminMonitorOwner;
  intelligence: {
    status: string;
    computedAt: string | null;
    recentHours: number | null;
    heatIndex: number | null;
    metrics: {
      newLast24h: number;
      totalInWindow: number;
      boundSourceCount: number;
      lastActivityAt: string | null;
    };
    trend: { date: string; count: number }[];
    chartKeywords: { name: string; count: number }[];
  };
  alerts: {
    total: number;
    items: Array<{
      id: string;
      body: string;
      reasonCode: string;
      notificationMode: string;
      feedItemId: string;
      sourceDisplayName: string;
      suppressReason: string;
      publishedAt: string | null;
      createdAt: string | null;
    }>;
  };
  notifications: {
    total: number;
    unread: number;
    items: Array<{
      id: string;
      alertId: string;
      title: string;
      body: string;
      readAt: string | null;
      createdAt: string | null;
    }>;
  };
  diagnostics: {
    windowHours: number;
    since: string;
    generatedAt: string;
    health: {
      level: 'ok' | 'warning' | 'critical';
      reasons: string[];
    };
    pipeline: {
      feedItems24h: AdminMonitorPipelineCounts;
      feedItems168h: AdminMonitorPipelineCounts;
      alerts24h: number;
      alerts168h: number;
      notifications24h: number;
      notifications168h: number;
    };
    sources: {
      total: number;
      enabled: number;
      disabled: number;
      stale: number;
      errored: number;
      items: AdminMonitorSourceDiagnostic[];
    };
    jobs: {
      total24h: number;
      failed24h: number;
      activeOrQueued: number;
      statusCounts: Record<string, number>;
      items: AdminMonitorJobDiagnostic[];
    };
    llm: {
      total24h: number;
      failed24h: number;
      statusCounts: Record<string, number>;
      latestFailure: AdminMonitorLlmDiagnostic | null;
      items: AdminMonitorLlmDiagnostic[];
    };
  };
};

export type AdminMonitorActionJobResult = {
  jobId: string;
  skipped: boolean;
};

type AdminMonitorPipelineCounts = {
  total: number;
  embedded: number;
  matched: number;
  failed: number;
  pending: number;
};

type AdminMonitorSourceDiagnostic = {
  id: string;
  displayName: string;
  kind: string;
  enabled: boolean;
  stale: boolean;
  hasRecentError: boolean;
  lastPolledAt: string | null;
  nextPollAt: string | null;
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
  lastError: string;
};

type AdminMonitorJobDiagnostic = {
  id: string;
  type: string;
  status: string;
  queue: string;
  trigger: string;
  sourceId: string | null;
  monitorId: string | null;
  feedItemId: string | null;
  attempts: number;
  maxAttempts: number;
  errorMessage: string;
  createdAt: string | null;
  scheduledAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  durationMs: number | null;
};

type AdminMonitorLlmDiagnostic = {
  id: string;
  task: string;
  status: string;
  invocationContext: string;
  jobId: string | null;
  feedItemId: string | null;
  providerSlug: string;
  model: string;
  latencyMs: number;
  errorMessage: string;
  createdAt: string | null;
};

@Injectable()
export class MonitorsAdminService {
  constructor(
    @InjectModel(Monitor.name) private readonly monitorModel: Model<MonitorDocument>,
    private readonly usersService: UsersService,
    private readonly monitorsService: MonitorsService,
    private readonly systemSettings: SystemSettingsService,
    private readonly alertMetrics: AlertDerivedMetricsService,
    @InjectModel(MonitorAlert.name)
    private readonly alertModel: Model<MonitorAlertDocument>,
    @InjectModel(Notification.name)
    private readonly notificationModel: Model<NotificationDocument>,
    @InjectModel(FeedItem.name)
    private readonly feedItemModel: Model<FeedItemDocument>,
    @InjectModel(Source.name)
    private readonly sourceModel: Model<SourceDocument>,
    @InjectModel(Job.name)
    private readonly jobModel: Model<JobDocument>,
    @InjectModel(LlmCallLog.name)
    private readonly llmCallLogModel: Model<LlmCallLogDocument>,
    private readonly monitorTuning: MonitorTuningService,
    private readonly scheduler: JobSchedulerService,
    private readonly subscriptions: MonitorSubscriptionsService,
  ) {}

  private defaultMinCosine(): number {
    return this.systemSettings.getCached().monitor.defaultMinCosine;
  }

  private defaultRecentHours(): number {
    return this.systemSettings.getCached().monitor.defaultRecentHours;
  }

  private defaultTimezone(): string {
    return this.systemSettings.getCached().app.defaultTimezone || 'Asia/Shanghai';
  }

  async list(query: ListAdminMonitorsQueryDto): Promise<{
    items: AdminMonitorListItem[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));
    const skip = (page - 1) * pageSize;
    const filter: Record<string, unknown> = { ...notDeletedFilter() };

    if (query.createStatus) {
      filter.createStatus = query.createStatus;
    }
    if (query.isOfficial === true) {
      filter.isOfficial = true;
    } else if (query.isOfficial === false) {
      filter.isOfficial = { $ne: true };
    }
    if (query.userId && Types.ObjectId.isValid(query.userId)) {
      filter.userId = new Types.ObjectId(query.userId);
    }
    if (query.ownerEmail?.trim()) {
      const ownerIds = await this.usersService.findIdsByEmailSearch(query.ownerEmail);
      if (!ownerIds.length) {
        return { items: [], total: 0, page, pageSize };
      }
      filter.userId = { $in: ownerIds.map((id) => new Types.ObjectId(id)) };
    }
    const search = query.search?.trim();
    if (search) {
      const esc = escapeRegex(search);
      filter.$or = [{ title: new RegExp(esc, 'i') }, { topicPrompt: new RegExp(esc, 'i') }];
    }

    const [docs, total] = await Promise.all([
      this.monitorModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean().exec(),
      this.monitorModel.countDocuments(filter).exec(),
    ]);

    const userIds = [...new Set(docs.map((d) => String(d.userId)))];
    const owners = await this.usersService.findManyByIds(userIds);
    const ownerMap = new Map(owners.map((o) => [o.id, o]));
    const officialIds = docs.filter((d) => Boolean(d.isOfficial)).map((d) => String(d._id));
    const subCounts = await this.subscriptions.countByMonitorIds(officialIds);

    const items = docs.map((d) =>
      this.toListItem(
        d,
        ownerMap.get(String(d.userId)),
        Boolean(d.isOfficial) ? (subCounts.get(String(d._id)) ?? 0) : 0,
      ),
    );
    return { items, total, page, pageSize };
  }

  async getOne(monitorId: string): Promise<AdminMonitorDetail> {
    const doc = await this.loadMonitorLean(monitorId);
    const owners = await this.usersService.findManyByIds([String(doc.userId)]);
    const owner = owners[0];
    const subCount = Boolean(doc.isOfficial)
      ? ((await this.subscriptions.countByMonitorIds([monitorId])).get(monitorId) ?? 0)
      : 0;
    const base = this.toListItem(doc, owner, subCount);
    const kw = doc.keywords;
    const ent = doc.entities;
    const sourceIds = (doc.sourceIds as Types.ObjectId[] | undefined) ?? [];
    const sourceIdStrs = sourceIds.map((x) => String(x));
    const mc = doc.minCosine;
    const keywords = Array.isArray(kw) ? kw.map((x) => String(x).trim()).filter(Boolean) : [];
    const entities = Array.isArray(ent) ? ent.map((x) => String(x).trim()).filter(Boolean) : [];
    const topicScope = normalizeTopicScope(doc.topicScope);
    return {
      ...base,
      description: String(doc.description ?? ''),
      keywords,
      entities,
      sourceIds: sourceIdStrs,
      sourceBindings: normalizeMonitorSourceBindings(doc.sourceBindings, sourceIdStrs),
      minCosine: typeof mc === 'number' && Number.isFinite(mc) ? Math.min(1, Math.max(0, mc)) : this.defaultMinCosine(),
      topicScope,
    };
  }

  async getOpsOverview(monitorId: string): Promise<AdminMonitorOpsOverview> {
    const doc = await this.loadMonitorLean(monitorId);
    const monitorOid = new Types.ObjectId(monitorId);
    const sourceIds = (doc.sourceIds as Types.ObjectId[] | undefined) ?? [];
    const owners = await this.usersService.findManyByIds([String(doc.userId)]);
    const owner = owners[0] ?? { id: String(doc.userId), email: '', username: '' };
    const recentHours = this.defaultRecentHours();
    const viewerTz = this.defaultTimezone();
    const nowMs = Date.now();
    const periodStartMs = nowMs - recentHours * 3600000;
    const ownerUserId = String(doc.userId);

    const [alertsInWindow, developmentCount, developmentActivityMs, alertRows, alertTotal, notificationRows, notificationTotal, notificationUnread] =
      await Promise.all([
        this.alertMetrics.listAlertsInWindow(monitorId, periodStartMs, nowMs, ownerUserId),
        this.alertMetrics.countDevelopmentsInWindow(monitorId, recentHours),
        this.alertMetrics.latestDevelopmentActivityMs(monitorId, periodStartMs, nowMs),
        this.alertModel
          .find({ monitorId: monitorOid })
          .sort({ publishedAt: -1, createdAt: -1 })
          .limit(20)
          .lean()
          .exec(),
        this.alertModel.countDocuments({ monitorId: monitorOid }).exec(),
        this.notificationModel
          .find({ monitorId: monitorOid, notificationKind: 'alert' })
          .select({
            alertId: 1,
            title: 1,
            body: 1,
            readAt: 1,
            createdAt: 1,
          })
          .sort({ createdAt: -1 })
          .limit(20)
          .lean()
          .exec(),
        this.notificationModel.countDocuments({
          monitorId: monitorOid,
          notificationKind: 'alert',
        }).exec(),
        this.notificationModel.countDocuments({
          monitorId: monitorOid,
          notificationKind: 'alert',
          readAt: null,
        }).exec(),
      ]);

    const liveMetrics = this.alertMetrics.computeMetricsFromAlerts(
      alertsInWindow,
      viewerTz,
      sourceIds.length,
      nowMs,
      developmentCount,
      developmentActivityMs,
    );
    const diagnostics = await this.buildDiagnostics(monitorOid, sourceIds);

    return {
      monitorId,
      owner,
      intelligence: {
        status: 'ready',
        computedAt: new Date(nowMs).toISOString(),
        recentHours,
        heatIndex: liveMetrics.heatIndex,
        metrics: {
          newLast24h: liveMetrics.newLast24h,
          totalInWindow: liveMetrics.totalInWindow,
          boundSourceCount: sourceIds.length,
          lastActivityAt: liveMetrics.lastActivityAt,
        },
        trend:
          liveMetrics.trend.length > 0 ? liveMetrics.trend : emptySevenDayTrend(viewerTz),
        chartKeywords: [],
      },
      alerts: {
        total: alertTotal,
        items: alertRows.map((row) => this.serializeOpsAlert(row)),
      },
      notifications: {
        total: notificationTotal,
        unread: notificationUnread,
        items: notificationRows.map((row) => this.serializeOpsNotification(row)),
      },
      diagnostics,
    };
  }

  async softDelete(monitorId: string): Promise<void> {
    await this.monitorsService.softDeleteForAdmin(monitorId);
  }

  async patchSources(
    monitorId: string,
    adminUserId: string,
    dto: PatchMonitorSourcesDto,
  ): Promise<AdminMonitorDetail> {
    await this.monitorsService.patchSourcesForAdmin(monitorId, adminUserId, dto);
    return this.getOne(monitorId);
  }

  async patchTopicScope(
    monitorId: string,
    adminUserId: string,
    dto: PatchMonitorTopicScopeDto,
  ): Promise<AdminMonitorDetail> {
    await this.monitorsService.patchTopicScopeForAdmin(monitorId, adminUserId, dto);
    return this.getOne(monitorId);
  }

  async getTuning(monitorId: string): Promise<AdminMonitorTuningProfileDto> {
    await this.loadMonitorLean(monitorId);
    return this.monitorTuning.getForAdmin(monitorId);
  }

  async patchTuning(
    monitorId: string,
    adminUserId: string,
    dto: MonitorTuningUpdateInput,
  ): Promise<AdminMonitorTuningProfileDto> {
    await this.loadMonitorLean(monitorId);
    return this.monitorTuning.updateForAdmin(monitorId, adminUserId, dto);
  }

  async rebuildVector(monitorId: string): Promise<AdminMonitorActionJobResult> {
    await this.loadMonitorLean(monitorId);
    return this.scheduler.enqueueReindexMonitor(monitorId, true, { trigger: 'manual' });
  }

  private async loadMonitorLean(monitorId: string): Promise<Record<string, unknown>> {
    if (!Types.ObjectId.isValid(monitorId)) {
      throw new NotFoundException('monitor_not_found');
    }
    const doc = await this.monitorModel
      .findOne({ _id: new Types.ObjectId(monitorId), ...notDeletedFilter() })
      .lean()
      .exec();
    if (!doc) {
      throw new NotFoundException('monitor_not_found');
    }
    return doc;
  }

  private toListItem(
    doc: Record<string, unknown>,
    owner?: { id: string; email: string; username: string },
    subscriberCount = 0,
  ): AdminMonitorListItem {
    const userId = String(doc.userId ?? '');
    const sourceIds = (doc.sourceIds as unknown[] | undefined) ?? [];
    const pausedAt = doc.pausedAt;
    return {
      id: String(doc._id),
      title: String(doc.title ?? ''),
      topicPrompt: String(doc.topicPrompt ?? ''),
      userId,
      owner: owner ?? { id: userId, email: '', username: '' },
      sourceCount: sourceIds.length,
      sourceCoverageStatus: normalizeSourceCoverageStatusValue(
        doc.sourceCoverageStatus,
        sourceIds.length,
      ),
      createStatus: String(doc.createStatus ?? 'ready'),
      isOfficial: Boolean(doc.isOfficial),
      pausedAt:
        pausedAt instanceof Date ? pausedAt.toISOString() : pausedAt ? String(pausedAt) : null,
      subscriberCount,
      createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt ?? ''),
      updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt ?? ''),
    };
  }

  private isoDate(value: unknown): string | null {
    if (!value) return null;
    if (value instanceof Date) return value.toISOString();
    const d = new Date(String(value));
    return Number.isNaN(d.getTime()) ? String(value) : d.toISOString();
  }

  private serializeOpsAlert(row: Record<string, unknown>): AdminMonitorOpsOverview['alerts']['items'][number] {
    return {
      id: String(row._id),
      body: String(row.quote ?? ''),
      reasonCode: String(row.reasonCode ?? ''),
      notificationMode: String(row.notificationMode ?? ''),
      feedItemId: String(row.feedItemId ?? ''),
      sourceDisplayName: String(row.sourceDisplayName ?? ''),
      suppressReason: String(row.suppressReason ?? ''),
      publishedAt: this.isoDate(row.publishedAt),
      createdAt: this.isoDate(row.createdAt),
    };
  }

  private serializeOpsNotification(row: Record<string, unknown>): AdminMonitorOpsOverview['notifications']['items'][number] {
    return {
      id: String(row._id),
      alertId: String(row.alertId ?? ''),
      title: String(row.title ?? ''),
      body: String(row.body ?? ''),
      readAt: this.isoDate(row.readAt),
      createdAt: this.isoDate(row.createdAt),
    };
  }

  private async buildDiagnostics(
    monitorOid: Types.ObjectId,
    sourceIds: Types.ObjectId[],
  ): Promise<AdminMonitorOpsOverview['diagnostics']> {
    const generatedAt = new Date();
    const since24h = new Date(generatedAt.getTime() - 24 * 60 * 60 * 1000);
    const since168h = new Date(generatedAt.getTime() - 168 * 60 * 60 * 1000);
    const alertFilter = { monitorId: monitorOid };
    const notificationFilter = { monitorId: monitorOid, notificationKind: 'alert' };

    const [
      feedItems24h,
      feedItems168h,
      alerts24h,
      alerts168h,
      notifications24h,
      notifications168h,
      sources,
      jobs,
      llm,
    ] = await Promise.all([
      this.countFeedPipeline(sourceIds, since24h),
      this.countFeedPipeline(sourceIds, since168h),
      this.alertModel
        .countDocuments({ ...alertFilter, publishedAt: { $gte: since24h } })
        .exec(),
      this.alertModel
        .countDocuments({ ...alertFilter, publishedAt: { $gte: since168h } })
        .exec(),
      this.notificationModel
        .countDocuments({ ...notificationFilter, createdAt: { $gte: since24h } })
        .exec(),
      this.notificationModel
        .countDocuments({ ...notificationFilter, createdAt: { $gte: since168h } })
        .exec(),
      this.buildSourceDiagnostics(sourceIds, generatedAt),
      this.buildJobDiagnostics(monitorOid, sourceIds, since24h),
      this.buildLlmDiagnostics(monitorOid, since24h),
    ]);

    const reasons: string[] = [];
    if (sources.total === 0) reasons.push('未绑定信源');
    if (sources.total > 0 && sources.enabled === 0) reasons.push('绑定信源均未启用');
    if (sources.stale > 0) reasons.push('存在长时间未更新的绑定信源');
    if (sources.errored > 0) reasons.push('绑定信源近期有抓取错误');
    if (feedItems24h.total === 0 && sources.enabled > 0) reasons.push('最近 24 小时绑定信源没有新条目');
    if (feedItems24h.failed > 0) reasons.push('最近 24 小时有条目处理失败');
    if (jobs.failed24h > 0) reasons.push('最近 24 小时有任务失败');
    if (llm.failed24h > 0) reasons.push('最近 24 小时有 LLM 调用失败');

    const level =
      sources.total === 0 || (sources.total > 0 && sources.enabled === 0)
        ? 'critical'
        : reasons.length
          ? 'warning'
          : 'ok';

    return {
      windowHours: 24,
      since: since24h.toISOString(),
      generatedAt: generatedAt.toISOString(),
      health: {
        level,
        reasons,
      },
      pipeline: {
        feedItems24h,
        feedItems168h,
        alerts24h,
        alerts168h,
        notifications24h,
        notifications168h,
      },
      sources,
      jobs,
      llm,
    };
  }

  private async countFeedPipeline(
    sourceIds: Types.ObjectId[],
    since: Date,
  ): Promise<AdminMonitorPipelineCounts> {
    if (!sourceIds.length) return this.emptyPipelineCounts();
    const baseFilter = {
      sourceId: { $in: sourceIds },
      publishedAt: { $gte: since },
    };
    const [total, embedded, matched, failed, pending] = await Promise.all([
      this.feedItemModel.countDocuments(baseFilter).exec(),
      this.feedItemModel.countDocuments({ ...baseFilter, pipelineStatus: 'embedded' }).exec(),
      this.feedItemModel.countDocuments({ ...baseFilter, pipelineStatus: 'matched' }).exec(),
      this.feedItemModel.countDocuments({ ...baseFilter, pipelineStatus: 'failed' }).exec(),
      this.feedItemModel
        .countDocuments({
          ...baseFilter,
          $or: [
            { pipelineStatus: 'pending' },
            { pipelineStatus: null },
            { pipelineStatus: { $exists: false } },
          ],
        })
        .exec(),
    ]);
    return { total, embedded, matched, failed, pending };
  }

  private emptyPipelineCounts(): AdminMonitorPipelineCounts {
    return {
      total: 0,
      embedded: 0,
      matched: 0,
      failed: 0,
      pending: 0,
    };
  }

  private async buildSourceDiagnostics(
    sourceIds: Types.ObjectId[],
    now: Date,
  ): Promise<AdminMonitorOpsOverview['diagnostics']['sources']> {
    if (!sourceIds.length) {
      return { total: 0, enabled: 0, disabled: 0, stale: 0, errored: 0, items: [] };
    }
    const rows = await this.sourceModel
      .find({ _id: { $in: sourceIds }, ...notDeletedFilter() })
      .select({
        kind: 1,
        displayName: 1,
        enabled: 1,
        pollIntervalSec: 1,
        lastPolledAt: 1,
        nextPollAt: 1,
        social: 1,
        web: 1,
      })
      .sort({ displayName: 1 })
      .limit(100)
      .lean()
      .exec();
    const items = rows.map((row) => this.serializeSourceDiagnostic(row, now));
    return {
      total: items.length,
      enabled: items.filter((item) => item.enabled).length,
      disabled: items.filter((item) => !item.enabled).length,
      stale: items.filter((item) => item.stale).length,
      errored: items.filter((item) => item.hasRecentError).length,
      items,
    };
  }

  private async buildJobDiagnostics(
    monitorOid: Types.ObjectId,
    sourceIds: Types.ObjectId[],
    since: Date,
  ): Promise<AdminMonitorOpsOverview['diagnostics']['jobs']> {
    const relationFilter = this.relatedJobFilter(monitorOid, sourceIds);
    const recentFilter = { ...relationFilter, createdAt: { $gte: since } };
    const [latestRows, statusRows] = await Promise.all([
      this.jobModel
        .find(recentFilter)
        .select({
          type: 1,
          status: 1,
          queue: 1,
          trigger: 1,
          sourceId: 1,
          monitorId: 1,
          feedItemId: 1,
          attempts: 1,
          maxAttempts: 1,
          errorMessage: 1,
          createdAt: 1,
          scheduledAt: 1,
          startedAt: 1,
          completedAt: 1,
          durationMs: 1,
        })
        .sort({ createdAt: -1 })
        .limit(20)
        .lean()
        .exec(),
      this.jobModel
        .aggregate<{ _id: string; count: number }>([
          { $match: recentFilter },
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ])
        .exec(),
    ]);
    const statusCounts = this.statusCounts(statusRows);
    const failed24h = statusCounts.failed ?? 0;
    const activeOrQueued =
      (statusCounts.pending ?? 0) + (statusCounts.queued ?? 0) + (statusCounts.active ?? 0);
    return {
      total24h: Object.values(statusCounts).reduce((sum, count) => sum + count, 0),
      failed24h,
      activeOrQueued,
      statusCounts,
      items: latestRows.map((row) => this.serializeJobDiagnostic(row)),
    };
  }

  private async buildLlmDiagnostics(
    monitorOid: Types.ObjectId,
    since: Date,
  ): Promise<AdminMonitorOpsOverview['diagnostics']['llm']> {
    const recentFilter = { monitorId: monitorOid, createdAt: { $gte: since } };
    const [latestRows, statusRows] = await Promise.all([
      this.llmCallLogModel
        .find(recentFilter)
        .select({
          task: 1,
          status: 1,
          invocationContext: 1,
          jobId: 1,
          feedItemId: 1,
          providerSlug: 1,
          model: 1,
          latencyMs: 1,
          errorMessage: 1,
          createdAt: 1,
        })
        .sort({ createdAt: -1 })
        .limit(20)
        .lean()
        .exec(),
      this.llmCallLogModel
        .aggregate<{ _id: string; count: number }>([
          { $match: recentFilter },
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ])
        .exec(),
    ]);
    const statusCounts = this.statusCounts(statusRows);
    const total24h = Object.values(statusCounts).reduce((sum, count) => sum + count, 0);
    const failed24h = Object.entries(statusCounts)
      .filter(([status]) => status !== 'succeeded')
      .reduce((sum, [, count]) => sum + count, 0);
    const items = latestRows.map((row) => this.serializeLlmDiagnostic(row));
    return {
      total24h,
      failed24h,
      statusCounts,
      latestFailure: items.find((item) => item.status !== 'succeeded') ?? null,
      items,
    };
  }

  private relatedJobFilter(
    monitorOid: Types.ObjectId,
    sourceIds: Types.ObjectId[],
  ): Record<string, unknown> {
    const relations: Record<string, unknown>[] = [{ monitorId: monitorOid }];
    if (sourceIds.length) relations.push({ sourceId: { $in: sourceIds } });
    return relations.length === 1 ? relations[0] : { $or: relations };
  }

  private statusCounts(rows: Array<{ _id: string | null; count: number }>): Record<string, number> {
    return rows.reduce<Record<string, number>>((acc, row) => {
      const key = String(row._id ?? 'unknown');
      acc[key] = Number(row.count ?? 0);
      return acc;
    }, {});
  }

  private serializeSourceDiagnostic(
    row: Record<string, unknown>,
    now: Date,
  ): AdminMonitorSourceDiagnostic {
    const social = (row.social ?? null) as Record<string, unknown> | null;
    const web = (row.web ?? null) as Record<string, unknown> | null;
    const lastSuccessAt =
      this.latestDate(social?.lastSuccessAt, web?.lastSuccessAt, row.lastPolledAt) ?? null;
    const lastErrorAt = this.latestDate(social?.lastErrorAt, web?.lastErrorAt) ?? null;
    const lastError = String(social?.lastError ?? web?.lastError ?? '');
    const enabled = row.enabled !== false;
    const stale = enabled ? this.isSourceStale(row, lastSuccessAt, now) : false;
    const hasRecentError =
      !!lastErrorAt &&
      now.getTime() - lastErrorAt.getTime() <= 24 * 60 * 60 * 1000 &&
      (!lastSuccessAt || lastErrorAt.getTime() >= lastSuccessAt.getTime());
    return {
      id: String(row._id),
      displayName: String(row.displayName ?? ''),
      kind: String(row.kind ?? ''),
      enabled,
      stale,
      hasRecentError,
      lastPolledAt: this.isoDate(row.lastPolledAt),
      nextPollAt: this.isoDate(row.nextPollAt),
      lastSuccessAt: this.isoDate(lastSuccessAt),
      lastErrorAt: this.isoDate(lastErrorAt),
      lastError,
    };
  }

  private isSourceStale(
    row: Record<string, unknown>,
    lastSuccessAt: Date | null,
    now: Date,
  ): boolean {
    const nextPollAt = this.asDate(row.nextPollAt);
    if (nextPollAt && nextPollAt.getTime() > now.getTime()) return false;
    if (!lastSuccessAt) return true;
    const pollIntervalSec =
      typeof row.pollIntervalSec === 'number' && Number.isFinite(row.pollIntervalSec)
        ? row.pollIntervalSec
        : null;
    const maxAgeMs = pollIntervalSec
      ? Math.max(6 * 60 * 60 * 1000, pollIntervalSec * 3 * 1000)
      : 48 * 60 * 60 * 1000;
    return now.getTime() - lastSuccessAt.getTime() > maxAgeMs;
  }

  private latestDate(...values: unknown[]): Date | null {
    return values
      .map((value) => this.asDate(value))
      .filter((value): value is Date => !!value)
      .sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
  }

  private asDate(value: unknown): Date | null {
    if (!value) return null;
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
    const d = new Date(String(value));
    return Number.isNaN(d.getTime()) ? null : d;
  }

  private serializeJobDiagnostic(row: Record<string, unknown>): AdminMonitorJobDiagnostic {
    return {
      id: String(row._id),
      type: String(row.type ?? ''),
      status: String(row.status ?? ''),
      queue: String(row.queue ?? ''),
      trigger: String(row.trigger ?? ''),
      sourceId: row.sourceId ? String(row.sourceId) : null,
      monitorId: row.monitorId ? String(row.monitorId) : null,
      feedItemId: row.feedItemId ? String(row.feedItemId) : null,
      attempts: Number(row.attempts ?? 0),
      maxAttempts: Number(row.maxAttempts ?? 0),
      errorMessage: String(row.errorMessage ?? ''),
      createdAt: this.isoDate(row.createdAt),
      scheduledAt: this.isoDate(row.scheduledAt),
      startedAt: this.isoDate(row.startedAt),
      completedAt: this.isoDate(row.completedAt),
      durationMs: typeof row.durationMs === 'number' ? row.durationMs : null,
    };
  }

  private serializeLlmDiagnostic(row: Record<string, unknown>): AdminMonitorLlmDiagnostic {
    return {
      id: String(row._id),
      task: String(row.task ?? ''),
      status: String(row.status ?? ''),
      invocationContext: String(row.invocationContext ?? ''),
      jobId: row.jobId ? String(row.jobId) : null,
      feedItemId: row.feedItemId ? String(row.feedItemId) : null,
      providerSlug: String(row.providerSlug ?? ''),
      model: String(row.model ?? ''),
      latencyMs: Number(row.latencyMs ?? 0),
      errorMessage: String(row.errorMessage ?? ''),
      createdAt: this.isoDate(row.createdAt),
    };
  }
}