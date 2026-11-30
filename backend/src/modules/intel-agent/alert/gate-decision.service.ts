import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { I18nService } from 'nestjs-i18n';
import type { AlertNotificationMode } from './schemas/monitor-alert.schema';
import {
  MonitorGateDecision,
  MonitorGateDecisionDocument,
  type GateFinalAction,
  type GateStageName,
} from './schemas/monitor-gate-decision.schema';
import { LoggerService } from '../../logger';
import { Source, SourceDocument } from '../../sources/schemas/source.schema';
import { OBJECT_STORAGE, type ObjectStorage } from '../../object-storage/object-storage.types';
import { loadSourceAvatarUrlByIds } from '../../sources/source-avatar-lookup.util';

const TTL_MS = 90 * 24 * 3600_000;
const TITLE_MAX = 300;

export type GateDecisionStageInput = {
  stage: GateStageName;
  action: string;
  reasonCode?: string;
  reasonText?: string;
  score?: number | null;
  band?: string;
};

export type GateDecisionLlmInput = {
  action?: string;
  reason?: string;
  promptHash?: string;
  callLogId?: string;
  latencyMs?: number | null;
  failed?: boolean;
  inScope?: boolean | null;
  scopeForced?: boolean;
  isStateChange?: boolean | null;
  stateChangeForced?: boolean;
};

export type RecordGateDecisionInput = {
  monitorId: string;
  userId: string;
  feedItemId: string;
  sourceId: string;
  clusterId?: string | null;
  finalAction: GateFinalAction;
  stages: GateDecisionStageInput[];
  sourceRole?: string;
  alertId?: string | null;
  llm?: GateDecisionLlmInput | null;
  recallForced?: boolean;
  notificationMode: AlertNotificationMode;
  itemTitle?: string;
  itemPublishedAt?: Date | null;
  sourceDisplayName?: string;
  recallOrigins?: string[];
  facetKind?: string | null;
  facetScore?: number | null;
  admissionOutcome?: 'admitted' | 'missed' | null;
};

export type GateDecisionListItem = {
  id: string;
  monitorId: string;
  feedItemId: string;
  sourceId: string;
  clusterId: string | null;
  finalAction: GateFinalAction;
  stages: Array<{
    stage: GateStageName;
    action: string;
    reasonCode: string;
    reasonText: string;
    score: number | null;
    band: string;
  }>;
  sourceRole: string;
  alertId: string | null;
  llm: {
    action: string;
    reason: string;
    promptHash: string;
    callLogId: string;
    latencyMs: number | null;
    failed: boolean;
    inScope: boolean | null;
    scopeForced: boolean;
    isStateChange: boolean | null;
    stateChangeForced: boolean;
  } | null;
  recallForced: boolean;
  notificationMode: AlertNotificationMode;
  itemTitle: string;
  itemPublishedAt: string | null;
  sourceDisplayName: string;
  recallOrigins: string[];
  facetKind: string | null;
  facetScore: number | null;
  admissionOutcome: 'admitted' | 'missed' | null;
  sourceAvatarUrl: string | null;
  summaryReason: string;
  createdAt: string;
};

@Injectable()
export class GateDecisionService {
  private readonly logger: LoggerService;
  private readonly resolveAvatarUrl = (key: string | null): string | null =>
    key && this.storage.isEnabled() ? this.storage.publicUrl(key) : null;

  constructor(
    @InjectModel(MonitorGateDecision.name)
    private readonly model: Model<MonitorGateDecisionDocument>,
    @InjectModel(Source.name)
    private readonly sourceModel: Model<SourceDocument>,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    private readonly i18n: I18nService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(GateDecisionService.name);
  }

  serialize(
    doc: MonitorGateDecisionDocument | Record<string, unknown>,
    avatarBySourceId?: Map<string, string | null>,
  ): GateDecisionListItem {
    const row = doc as Record<string, unknown>;
    const stagesRaw = Array.isArray(row.stages) ? row.stages : [];
    const stages = stagesRaw.map((s) => {
      const st = s as Record<string, unknown>;
      return {
        stage: st.stage as GateStageName,
        action: String(st.action ?? ''),
        reasonCode: String(st.reasonCode ?? ''),
        reasonText: String(st.reasonText ?? ''),
        score: typeof st.score === 'number' && Number.isFinite(st.score) ? st.score : null,
        band: String(st.band ?? ''),
      };
    });
    const last = stages.length ? stages[stages.length - 1] : null;
    const llmRaw = row.llm as Record<string, unknown> | null | undefined;
    const sourceId = String(row.sourceId ?? '');
    return {
      id: String(row._id ?? ''),
      monitorId: String(row.monitorId ?? ''),
      feedItemId: String(row.feedItemId ?? ''),
      sourceId,
      clusterId: row.clusterId ? String(row.clusterId) : null,
      finalAction: row.finalAction as GateFinalAction,
      stages,
      sourceRole: String(row.sourceRole ?? ''),
      alertId: row.alertId ? String(row.alertId) : null,
      llm: llmRaw
        ? {
            action: String(llmRaw.action ?? ''),
            reason: String(llmRaw.reason ?? ''),
            promptHash: String(llmRaw.promptHash ?? ''),
            callLogId: String(llmRaw.callLogId ?? ''),
            latencyMs:
              typeof llmRaw.latencyMs === 'number' && Number.isFinite(llmRaw.latencyMs)
                ? llmRaw.latencyMs
                : null,
            failed: Boolean(llmRaw.failed),
            inScope:
              typeof llmRaw.inScope === 'boolean' ? llmRaw.inScope : null,
            scopeForced: Boolean(llmRaw.scopeForced),
            isStateChange:
              typeof llmRaw.isStateChange === 'boolean' ? llmRaw.isStateChange : null,
            stateChangeForced: Boolean(llmRaw.stateChangeForced),
          }
        : null,
      recallForced: Boolean(row.recallForced),
      notificationMode: row.notificationMode as AlertNotificationMode,
      itemTitle: String(row.itemTitle ?? ''),
      itemPublishedAt: row.itemPublishedAt
        ? new Date(row.itemPublishedAt as Date).toISOString()
        : null,
      sourceDisplayName: String(row.sourceDisplayName ?? ''),
      recallOrigins: Array.isArray(row.recallOrigins)
        ? row.recallOrigins.map((value) => String(value)).slice(0, 4)
        : [],
      facetKind: row.facetKind ? String(row.facetKind) : null,
      facetScore:
        typeof row.facetScore === 'number' && Number.isFinite(row.facetScore)
          ? row.facetScore
          : null,
      admissionOutcome:
        row.admissionOutcome === 'admitted' || row.admissionOutcome === 'missed'
          ? row.admissionOutcome
          : null,
      sourceAvatarUrl: avatarBySourceId?.get(sourceId) ?? null,
      // Prefer reasonCode so clients can i18n; reasonText is freeform (e.g. LLM) when present
      summaryReason:
        last?.reasonCode || last?.reasonText || String(row.finalAction ?? ''),
      createdAt: row.createdAt
        ? new Date(row.createdAt as Date).toISOString()
        : new Date(0).toISOString(),
    };
  }

  async record(input: RecordGateDecisionInput): Promise<string> {
    const now = new Date();
    const stages = (input.stages ?? []).map((s) => ({
      stage: s.stage,
      action: String(s.action ?? '').slice(0, 32),
      reasonCode: String(s.reasonCode ?? '').slice(0, 64),
      reasonText: String(s.reasonText ?? '').slice(0, 500),
      score: typeof s.score === 'number' && Number.isFinite(s.score) ? s.score : null,
      band: String(s.band ?? '').slice(0, 16),
    }));
    const llm = input.llm
      ? {
          action: String(input.llm.action ?? '').slice(0, 16),
          reason: String(input.llm.reason ?? '').slice(0, 500),
          promptHash: String(input.llm.promptHash ?? '').slice(0, 64),
          callLogId: String(input.llm.callLogId ?? '').slice(0, 32),
          latencyMs:
            typeof input.llm.latencyMs === 'number' && Number.isFinite(input.llm.latencyMs)
              ? Math.round(input.llm.latencyMs)
              : null,
          failed: Boolean(input.llm.failed),
          inScope:
            typeof input.llm.inScope === 'boolean' ? input.llm.inScope : null,
          scopeForced: Boolean(input.llm.scopeForced),
          isStateChange:
            typeof input.llm.isStateChange === 'boolean' ? input.llm.isStateChange : null,
          stateChangeForced: Boolean(input.llm.stateChangeForced),
        }
      : null;

    const monitorOid = new Types.ObjectId(input.monitorId);
    const feedItemOid = new Types.ObjectId(input.feedItemId);
    const decisionKey = {
      monitorId: monitorOid,
      feedItemId: feedItemOid,
      notificationMode: input.notificationMode,
    };
    const decisionUpdate = {
      $set: {
        monitorId: new Types.ObjectId(input.monitorId),
        userId: new Types.ObjectId(input.userId),
        feedItemId: new Types.ObjectId(input.feedItemId),
        sourceId: new Types.ObjectId(input.sourceId),
        clusterId:
          input.clusterId && Types.ObjectId.isValid(input.clusterId)
            ? new Types.ObjectId(input.clusterId)
            : null,
        finalAction: input.finalAction,
        stages,
        sourceRole: String(input.sourceRole ?? '').slice(0, 32),
        alertId:
          input.alertId && Types.ObjectId.isValid(input.alertId)
            ? new Types.ObjectId(input.alertId)
            : null,
        llm,
        recallForced: Boolean(input.recallForced),
        notificationMode: input.notificationMode,
        itemTitle: String(input.itemTitle ?? '').trim().slice(0, TITLE_MAX),
        itemPublishedAt: input.itemPublishedAt ?? null,
        sourceDisplayName: String(input.sourceDisplayName ?? '').slice(0, 200),
        recallOrigins: (input.recallOrigins ?? []).map((value) => String(value).slice(0, 32)).slice(0, 4),
        facetKind: input.facetKind ? String(input.facetKind).slice(0, 16) : null,
        facetScore:
          typeof input.facetScore === 'number' && Number.isFinite(input.facetScore)
            ? input.facetScore
            : null,
        admissionOutcome: input.admissionOutcome ?? null,
      },
      $setOnInsert: {
        expireAt: new Date(now.getTime() + TTL_MS),
      },
    };

    try {
      const doc = await this.model
        .findOneAndUpdate(decisionKey, decisionUpdate, { upsert: true, new: true })
        .exec();
      return doc ? String(doc._id) : '';
    } catch (e) {
      if ((e as { code?: number })?.code === 11000) {
        const existing = await this.model.findOne(decisionKey).select({ _id: 1 }).lean().exec();
        return existing ? String(existing._id) : '';
      }
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.warn(
        `event=gate_decision_record_fail monitorId=${input.monitorId} feedItemId=${input.feedItemId} err=${msg}`,
      );
      return '';
    }
  }

  async exists(
    monitorId: string,
    feedItemId: string,
    notificationMode: AlertNotificationMode,
  ): Promise<boolean> {
    if (
      !Types.ObjectId.isValid(monitorId) ||
      !Types.ObjectId.isValid(feedItemId)
    ) {
      return false;
    }
    const row = await this.model
      .exists({
        monitorId: new Types.ObjectId(monitorId),
        feedItemId: new Types.ObjectId(feedItemId),
        notificationMode,
        $or: [
          {
            finalAction: 'drop',
            // admission miss allows later rematch / retune re-evaluation
            admissionOutcome: { $nin: ['missed'] },
          },
          { finalAction: 'wake', alertId: { $type: 'objectId' } },
        ],
      })
      .exec();
    return Boolean(row);
  }

  async attachAlertId(decisionId: string, alertId: string): Promise<void> {
    if (!Types.ObjectId.isValid(decisionId) || !Types.ObjectId.isValid(alertId)) return;
    await this.model
      .updateOne(
        { _id: new Types.ObjectId(decisionId) },
        { $set: { alertId: new Types.ObjectId(alertId) } },
      )
      .exec();
  }

  async listForMonitor(
    monitorId: string,
    opts: {
      page?: number;
      pageSize?: number;
      recentHours?: number;
      action?: GateFinalAction;
    } = {},
  ): Promise<{
    items: GateDecisionListItem[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    if (!Types.ObjectId.isValid(monitorId)) {
      throw new NotFoundException(this.i18n.t('error.monitor_not_found'));
    }
    const page = Math.max(1, opts.page ?? 1);
    const pageSize = Math.min(50, Math.max(1, opts.pageSize ?? 20));
    const filter: Record<string, unknown> = {
      monitorId: new Types.ObjectId(monitorId),
    };
    if (opts.action) {
      filter.finalAction = opts.action;
    }
    if (opts.recentHours && opts.recentHours > 0) {
      filter.createdAt = {
        $gte: new Date(Date.now() - opts.recentHours * 3600_000),
      };
    }
    const [total, rows] = await Promise.all([
      this.model.countDocuments(filter).exec(),
      this.model
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean()
        .exec(),
    ]);
    const avatarBySourceId = await loadSourceAvatarUrlByIds(
      this.sourceModel,
      this.resolveAvatarUrl,
      rows.map((r) => String((r as { sourceId?: Types.ObjectId }).sourceId ?? '')),
    );
    return {
      items: rows.map((r) =>
        this.serialize(r as unknown as Record<string, unknown>, avatarBySourceId),
      ),
      total,
      page,
      pageSize,
    };
  }

  /** Latest single judgment time across monitors (patrol heartbeat) */
  async latestCreatedAtForMonitors(monitorIds: string[]): Promise<Date | null> {
    const oids = monitorIds
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));
    if (!oids.length) return null;
    const row = await this.model
      .findOne({ monitorId: oids.length === 1 ? oids[0] : { $in: oids } })
      .sort({ createdAt: -1 })
      .select({ createdAt: 1 })
      .lean()
      .exec();
    const at = (row as { createdAt?: Date } | null)?.createdAt;
    return at instanceof Date && !Number.isNaN(at.getTime()) ? at : null;
  }

  /** Single monitor: aggregate wake/drop by finalAction (createdAt window) */
  async countByAction(monitorId: string, recentHours: number): Promise<GateActionStats> {
    if (!Types.ObjectId.isValid(monitorId)) return emptyGateActionStats();
    return this.countByActionForMonitors([monitorId], recentHours);
  }

  /** One-shot aggregate across monitors to avoid N counts on the home page */
  async countByActionForMonitors(
    monitorIds: string[],
    recentHours: number,
  ): Promise<GateActionStats> {
    const oids = monitorIds
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));
    if (!oids.length || !(recentHours > 0)) return emptyGateActionStats();

    const match: Record<string, unknown> = {
      monitorId: oids.length === 1 ? oids[0] : { $in: oids },
      createdAt: { $gte: new Date(Date.now() - recentHours * 3600_000) },
    };

    const rows = await this.model
      .aggregate<{ _id: string; count: number }>([
        { $match: match },
        { $group: { _id: '$finalAction', count: { $sum: 1 } } },
      ])
      .exec();

    const stats = emptyGateActionStats();
    for (const row of rows) {
      const n = typeof row.count === 'number' && Number.isFinite(row.count) ? row.count : 0;
      if (row._id === 'wake') stats.wake = n;
      else if (row._id === 'drop') stats.drop = n;
    }
    stats.total = stats.wake + stats.drop;
    return stats;
  }

  /** Latest judgments across monitors (only fields needed for child payloads) */
  async listRecentForMonitors(
    monitorIds: string[],
    opts: { limit?: number; recentHours?: number } = {},
  ): Promise<
    Array<{
      id: string;
      monitorId: string;
      feedItemId: string;
      finalAction: GateFinalAction;
      itemTitle: string;
      createdAt: string;
    }>
  > {
    const oids = monitorIds
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));
    const limit = Math.min(80, Math.max(1, opts.limit ?? 80));
    if (!oids.length) return [];
    const filter: Record<string, unknown> = {
      monitorId: oids.length === 1 ? oids[0] : { $in: oids },
    };
    if (opts.recentHours && opts.recentHours > 0) {
      filter.createdAt = { $gte: new Date(Date.now() - opts.recentHours * 3600_000) };
    }
    const rows = await this.model
      .find(filter)
      .select({ _id: 1, monitorId: 1, feedItemId: 1, finalAction: 1, itemTitle: 1, createdAt: 1 })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean()
      .exec();
    return rows.map((r) => {
      const row = r as unknown as {
        _id: unknown;
        monitorId: unknown;
        feedItemId?: unknown;
        finalAction: GateFinalAction;
        itemTitle?: string;
        createdAt?: Date;
      };
      return {
        id: String(row._id),
        monitorId: String(row.monitorId),
        feedItemId: row.feedItemId ? String(row.feedItemId) : '',
        finalAction: row.finalAction,
        itemTitle: String(row.itemTitle ?? "").trim(),
        createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
      };
    });
  }
}

export type GateActionStats = {
  wake: number;
  drop: number;
  total: number;
};

export function emptyGateActionStats(): GateActionStats {
  return { wake: 0, drop: 0, total: 0 };
}
