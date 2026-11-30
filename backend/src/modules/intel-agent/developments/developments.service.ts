import { Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types, type PipelineStage } from 'mongoose';
import { I18nService } from 'nestjs-i18n';
import {
  DEVELOPMENT_SEVERITIES,
  DEVELOPMENT_TYPES,
  MonitorDevelopment,
  MonitorDevelopmentDocument,
  type DevelopmentSeverity,
  type DevelopmentType,
} from './schemas/monitor-development.schema';
import { MonitorAlert, MonitorAlertDocument } from '../alert/schemas/monitor-alert.schema';
import { Monitor, MonitorDocument } from '../../monitors/schemas/monitor.schema';
import { fillLastMeaningfulAtIfMissing, isoFromUnknown } from './last-meaningful-at.util';
import { COLD_START } from '../alert/cold-start.defaults';
import { normalizeStructuredFact } from './structured-fact.util';
import { FeedItem, FeedItemDocument } from '../../feed-items/schemas/feed-item.schema';
import {
  isDisplayableEvidenceImageUrl,
  resolveEvidenceDisplayImageUrl,
} from '../../feed-items/evidence-image-key.util';
import { Source, SourceDocument } from '../../sources/schemas/source.schema';
import { OBJECT_STORAGE } from '../../object-storage/object-storage.types';
import type { ObjectStorage } from '../../object-storage/object-storage.types';
import { loadSourceMetaByFeedItemIds } from '../../sources/source-avatar-lookup.util';
import {
  normalizeTimePrecision,
  type TimePrecision,
} from '../../feed-items/time-precision';
import { resolveMergePrimaryAt } from '../alert/creation-baseline.util';
import { resolvePersistLocale } from '../../../common/utils/locale.utils';

export type DevelopmentUpdateBeat = {
  at: string;
  feedItemId: string | null;
  title: string;
};

export type DevelopmentListItem = {
  id: string;
  monitorId: string;
  title: string;
  summary: string;
  rationale: string;
  whyItMatters: string;
  watchNext: string;
  structuredFact: Record<string, unknown> | null;
  type: DevelopmentType;
  severity: DevelopmentSeverity;
  noveltyScore: number;
  confidence: number;
  evidenceItemIds: string[];
  clusterIds: string[];
  primaryEvidenceItemId: string | null;
  /** Merge key (hot-path soft merge write-back; optionally exposed on read APIs) */
  mergeScopeKey?: string;
  /** Primary evidence source display name (read-path batch fill) */
  primarySourceDisplayName?: string;
  /** Primary evidence source avatar URL (read-path batch fill) */
  primarySourceAvatarUrl?: string | null;
  /** Primary evidence title and original link (read-path batch fill; omitted when no primary) */
  primaryEvidence?: {
    feedItemId: string;
    title: string;
    link: string;
  } | null;
  /** Evidence images (primary preferred, max 3; read-path batch fill) */
  evidenceImages?: Array<{
    feedItemId: string;
    url: string;
  }>;
  /** Deduped sources involved in evidence (primary first; read-path batch fill) */
  sourcePreviews?: Array<{
    sourceId: string;
    displayName: string;
    avatarUrl: string | null;
  }>;
  alertIds: string[];
  gateDecisionId: string | null;
  shouldNotify: boolean;
  suppressReason: string;
  stateDelta: {
    addedFacts: string[];
    changedFacts: string[];
    openQuestions: string[];
    watchNext: string[];
  };
  occurredAt: string;
  timelineAt: string;
  /** instant = with time of day; day = calendar day only */
  timePrecision: TimePrecision;
  /** Last substantive update; null for historical cards */
  lastMeaningfulAt: string | null;
  updates: DevelopmentUpdateBeat[];
  locale: string;
  createdAt: string | null;
};

export type CreateDevelopmentInput = {
  monitorId: string;
  userId: string;
  title: string;
  summary: string;
  rationale?: string;
  whyItMatters?: string;
  watchNext?: string;
  structuredFact?: Record<string, unknown> | null;
  type?: DevelopmentType;
  severity?: DevelopmentSeverity;
  noveltyScore?: number;
  confidence?: number;
  evidenceItemIds: string[];
  clusterIds?: string[];
  primaryEvidenceItemId?: string | null;
  alertIds?: string[];
  gateDecisionId?: string | null;
  mergeScopeKey: string;
  occurredAt: Date;
  timelineAt?: Date;
  timePrecision?: TimePrecision;
  locale?: string;
  lastMeaningfulAt?: Date;
  updates?: Array<{ at: Date; feedItemId: Types.ObjectId | null; title: string }>;
};

export type MergeDevelopmentInput = {
  title?: string;
  summary?: string;
  rationale?: string;
  whyItMatters?: string;
  watchNext?: string;
  structuredFact?: Record<string, unknown> | null;
  severity?: DevelopmentSeverity;
  noveltyScore?: number;
  confidence?: number;
  evidenceItemIds?: string[];
  clusterIds?: string[];
  primaryEvidenceItemId?: string | null;
  alertId?: string;
  gateDecisionId?: string | null;
  occurredAt?: Date;
  timelineAt?: Date;
  timePrecision?: TimePrecision;
  /** New evidence publish time; used for earlier timeline / whether to replace primary */
  evidencePublishedAt?: Date;
  recordMeaningfulUpdate?: boolean;
  meaningfulBeat?: { at: Date; feedItemId: Types.ObjectId | null; title: string };
};

export type AuthoredUpsertInput = {
  monitorId: string;
  userId: string;
  title: string;
  summary: string;
  rationale?: string;
  whyItMatters?: string;
  watchNext?: string;
  structuredFact?: Record<string, unknown> | null;
  severity?: DevelopmentSeverity;
  noveltyScore?: number;
  confidence?: number;
  evidenceItemIds: string[];
  clusterIds?: string[];
  primaryEvidenceItemId?: string | null;
  alertIds?: string[];
  gateDecisionId?: string | null;
  mergeScopeKey: string;
  occurredAt: Date;
  timelineAt?: Date;
  timePrecision?: TimePrecision;
  lastMeaningfulAt?: Date;
  locale?: string;
  /** upsert_text updates copy; evidence_only only appends evidence */
  mergeMode?: 'upsert_text' | 'evidence_only';
};

export type AuthoredUpsertResult = {
  development: DevelopmentListItem;
  created: boolean;
  textChanged: boolean;
};

export type UpsertDevelopmentResult = {
  development: DevelopmentListItem;
  created: boolean;
};

@Injectable()
export class DevelopmentsService {
  constructor(
    @InjectModel(MonitorDevelopment.name)
    private readonly developmentModel: Model<MonitorDevelopmentDocument>,
    @InjectModel(MonitorAlert.name)
    private readonly alertModel: Model<MonitorAlertDocument>,
    private readonly i18n: I18nService,
    @InjectModel(FeedItem.name)
    private readonly feedItemModel?: Model<FeedItemDocument>,
    @InjectModel(Source.name)
    private readonly sourceModel?: Model<SourceDocument>,
    @Inject(OBJECT_STORAGE)
    private readonly storage?: ObjectStorage,
    @Optional()
    @InjectModel(Monitor.name)
    private readonly monitorModel?: Model<MonitorDocument>,
  ) {}

  serialize(doc: MonitorDevelopmentDocument | Record<string, unknown>): DevelopmentListItem {
    const row = doc as Record<string, unknown>;
    const id = String(row._id ?? '');
    const typeRaw = String(row.type ?? 'update');
    const severityRaw = String(row.severity ?? 'medium');
    return {
      id,
      monitorId: String(row.monitorId ?? ''),
      title: String(row.title ?? ''),
      summary: String(row.summary ?? ''),
      rationale: String(row.rationale ?? ''),
      type: (DEVELOPMENT_TYPES as readonly string[]).includes(typeRaw)
        ? (typeRaw as DevelopmentType)
        : 'update',
      severity: (DEVELOPMENT_SEVERITIES as readonly string[]).includes(severityRaw)
        ? (severityRaw as DevelopmentSeverity)
        : 'medium',
      noveltyScore: clamp01(Number(row.noveltyScore ?? 0.5)),
      confidence: clamp01(Number(row.confidence ?? 0.5)),
      whyItMatters: String(row.whyItMatters ?? '').slice(0, 500),
      watchNext: String(row.watchNext ?? '').slice(0, 300),
      structuredFact: normalizeStructuredFact(row.structuredFact) as Record<string, unknown> | null,
      evidenceItemIds: toIdList(row.evidenceItemIds),
      clusterIds: toIdList(row.clusterIds),
      primaryEvidenceItemId: row.primaryEvidenceItemId
        ? String(row.primaryEvidenceItemId)
        : null,
      mergeScopeKey: row.mergeScopeKey ? String(row.mergeScopeKey) : undefined,
      alertIds: toIdList(row.alertIds),
      gateDecisionId: row.gateDecisionId ? String(row.gateDecisionId) : null,
      shouldNotify: false,
      suppressReason: '',
      stateDelta: {
        addedFacts: [],
        changedFacts: [],
        openQuestions: [],
        watchNext: [],
      },
      occurredAt: toIso(row.occurredAt),
      timelineAt: toIso(row.timelineAt ?? row.occurredAt),
      timePrecision: normalizeTimePrecision(row.timePrecision),
      lastMeaningfulAt: row.lastMeaningfulAt ? toIso(row.lastMeaningfulAt) : null,
      updates: Array.isArray(row.updates)
        ? (row.updates as Array<{ at?: unknown; feedItemId?: unknown; title?: unknown }>)
            .map((u) => ({
              at: toIso(u.at),
              feedItemId: u.feedItemId ? String(u.feedItemId) : null,
              title: String(u.title ?? '').slice(0, 80),
            }))
            .filter((u) => Boolean(u.at))
        : [],
      // Do not default to zh-CN: English body would be misjudged as "already target language" on Chinese user paths
      locale: String(row.locale ?? '').trim(),
      createdAt: row.createdAt ? toIso(row.createdAt) : null,
    };
  }

  async create(input: CreateDevelopmentInput): Promise<DevelopmentListItem> {
    return (await this.upsertByScope(input)).development;
  }

  async upsertByScope(input: CreateDevelopmentInput): Promise<UpsertDevelopmentResult> {
    const evidenceOids = toObjectIds(input.evidenceItemIds);
    const clusterOids = toObjectIds(input.clusterIds ?? []);
    const alertOids = toObjectIds(input.alertIds ?? []);
    const primary =
      input.primaryEvidenceItemId && Types.ObjectId.isValid(input.primaryEvidenceItemId)
        ? new Types.ObjectId(input.primaryEvidenceItemId)
        : evidenceOids[0] ?? null;
    const occurredAt = input.occurredAt;
    const mergeScopeKey = input.mergeScopeKey.trim().slice(0, 64);
    const timelineAt = input.timelineAt ?? occurredAt;
    const insertBeat =
      input.updates?.[0] ??
      toMeaningfulBeat({
        at: occurredAt,
        feedItemId: input.primaryEvidenceItemId,
        title: input.title,
      });
    const result = await this.developmentModel
      .findOneAndUpdate(
        {
          monitorId: new Types.ObjectId(input.monitorId),
          mergeScopeKey,
        },
        {
          $setOnInsert: {
            monitorId: new Types.ObjectId(input.monitorId),
            userId: new Types.ObjectId(input.userId),
            title: input.title.slice(0, 300),
            summary: input.summary.slice(0, 4000),
            rationale: String(input.rationale ?? '').slice(0, 800),
            whyItMatters: String(input.whyItMatters ?? '').slice(0, 500),
            watchNext: String(input.watchNext ?? '').slice(0, 300),
            structuredFact: normalizeStructuredFact(input.structuredFact),
            type: input.type ?? 'update',
            severity: input.severity ?? 'medium',
            noveltyScore: clamp01(input.noveltyScore ?? 0.5),
            confidence: clamp01(input.confidence ?? 0.5),
            primaryEvidenceItemId: primary,
            gateDecisionId:
              input.gateDecisionId && Types.ObjectId.isValid(input.gateDecisionId)
                ? new Types.ObjectId(input.gateDecisionId)
                : null,
            mergeScopeKey,
            locale: resolvePersistLocale(input.title, input.summary, input.locale),
            timePrecision: normalizeTimePrecision(input.timePrecision),
            lastMeaningfulAt: input.lastMeaningfulAt ?? occurredAt,
            updates: input.updates?.length ? input.updates : [insertBeat],
          },
          $addToSet: {
            evidenceItemIds: { $each: evidenceOids },
            clusterIds: { $each: clusterOids },
            alertIds: { $each: alertOids },
          },
          $min: {
            occurredAt,
            timelineAt,
          },
        },
        { new: true, upsert: true, includeResultMetadata: true },
      )
      .exec();
    const metadata = result as unknown as {
      value?: MonitorDevelopmentDocument | Record<string, unknown> | null;
      lastErrorObject?: { updatedExisting?: boolean };
    };
    const doc = metadata.value ?? (result as unknown as MonitorDevelopmentDocument);
    if (!doc) {
      throw new Error('development_upsert_empty_result');
    }
    if (this.monitorModel && Types.ObjectId.isValid(input.monitorId)) {
      await this.monitorModel
        .updateOne(
          {
            _id: new Types.ObjectId(input.monitorId),
            deletedAt: null,
            $or: [
              { baselineStatus: 'empty' },
              { baselineStatus: 'limited' },
              { productStatus: 'insufficient_evidence' },
            ],
          },
          {
            $set: {
              baselineStatus: 'ready',
              productStatus: 'watching',
            },
            $pull: { createHints: 'topic_may_be_narrow' },
          },
        )
        .exec()
        .catch(() => undefined);
    }
    return {
      development: this.serialize(doc),
      created: metadata.lastErrorObject?.updatedExisting === false,
    };
  }

  async merge(
    developmentId: string,
    monitorId: string,
    input: MergeDevelopmentInput,
  ): Promise<DevelopmentListItem | null> {
    if (!Types.ObjectId.isValid(developmentId) || !Types.ObjectId.isValid(monitorId)) {
      return null;
    }
    const incomingAt =
      input.evidencePublishedAt ??
      input.occurredAt ??
      input.timelineAt ??
      null;
    const hasIncomingAt = Boolean(incomingAt && !Number.isNaN(incomingAt.getTime()));
    const incomingPrecision = normalizeTimePrecision(input.timePrecision);
    const meaningfulBeat = input.meaningfulBeat;
    const meaningfulAt = meaningfulBeat?.at;
    const shouldRecordMeaningful =
      Boolean(input.recordMeaningfulUpdate) &&
      Boolean(meaningfulBeat) &&
      Boolean(meaningfulAt && !Number.isNaN(meaningfulAt.getTime()));
    const primary =
      input.primaryEvidenceItemId && Types.ObjectId.isValid(input.primaryEvidenceItemId)
        ? new Types.ObjectId(input.primaryEvidenceItemId)
        : null;
    const evidenceOids = toObjectIds(input.evidenceItemIds ?? []);
    const clusterOids = toObjectIds(input.clusterIds ?? []);
    const alertOids =
      input.alertId && Types.ObjectId.isValid(input.alertId)
        ? [new Types.ObjectId(input.alertId)]
        : [];

    const existing = await this.developmentModel
      .findOne({
        _id: new Types.ObjectId(developmentId),
        monitorId: new Types.ObjectId(monitorId),
      })
      .select({
        occurredAt: 1,
        timelineAt: 1,
        timePrecision: 1,
        primaryEvidenceItemId: 1,
        lastMeaningfulAt: 1,
      })
      .lean()
      .exec();
    if (!existing) return null;

    let nextOccurredAt: Date | null = null;
    let nextPrecision: TimePrecision | null = null;
    if (hasIncomingAt && incomingAt) {
      const resolved = resolveMergePrimaryAt({
        existingAt: existing.occurredAt as Date | undefined,
        existingPrecision: existing.timePrecision as string | undefined,
        incomingAt,
        incomingPrecision,
      });
      nextOccurredAt = resolved.occurredAt;
      nextPrecision = resolved.timePrecision;
    }

    const existingPrimary = existing.primaryEvidenceItemId
      ? String(existing.primaryEvidenceItemId)
      : null;
    const existingOccurredMs =
      existing.occurredAt instanceof Date ? existing.occurredAt.getTime() : NaN;
    const shouldReplacePrimary =
      Boolean(primary) &&
      hasIncomingAt &&
      incomingAt &&
      (!existingPrimary ||
        (Number.isFinite(existingOccurredMs) && incomingAt.getTime() < existingOccurredMs) ||
        (nextOccurredAt != null && nextOccurredAt.getTime() < existingOccurredMs));
    const primaryValue = shouldReplacePrimary
      ? primary
      : primary && !existingPrimary
        ? primary
        : undefined;

    let nextLastMeaningfulAt: Date | null = null;
    if (shouldRecordMeaningful && meaningfulAt) {
      const prev =
        existing.lastMeaningfulAt instanceof Date && !Number.isNaN(existing.lastMeaningfulAt.getTime())
          ? existing.lastMeaningfulAt
          : null;
      nextLastMeaningfulAt = prev && prev.getTime() > meaningfulAt.getTime() ? prev : meaningfulAt;
    }

    const updated = await this.developmentModel
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(developmentId),
          monitorId: new Types.ObjectId(monitorId),
        },
        {
          $set: {
            ...(input.title?.trim() ? { title: input.title.trim().slice(0, 300) } : {}),
            ...(input.summary?.trim() ? { summary: input.summary.trim().slice(0, 4000) } : {}),
            ...(input.rationale !== undefined
              ? { rationale: String(input.rationale).slice(0, 800) }
              : {}),
            ...(input.whyItMatters !== undefined
              ? { whyItMatters: String(input.whyItMatters).slice(0, 500) }
              : {}),
            ...(input.watchNext !== undefined
              ? { watchNext: String(input.watchNext).slice(0, 300) }
              : {}),
            ...(input.structuredFact !== undefined
              ? { structuredFact: normalizeStructuredFact(input.structuredFact) }
              : {}),
            ...(input.severity &&
            (DEVELOPMENT_SEVERITIES as readonly string[]).includes(input.severity)
              ? { severity: input.severity }
              : {}),
            ...(input.noveltyScore !== undefined
              ? { noveltyScore: clamp01(input.noveltyScore) }
              : {}),
            ...(input.confidence !== undefined ? { confidence: clamp01(input.confidence) } : {}),
            ...(input.gateDecisionId && Types.ObjectId.isValid(input.gateDecisionId)
              ? { gateDecisionId: new Types.ObjectId(input.gateDecisionId) }
              : {}),
            ...(nextOccurredAt
              ? {
                  occurredAt: nextOccurredAt,
                  timelineAt: nextOccurredAt,
                  timePrecision: nextPrecision ?? 'instant',
                }
              : {}),
            ...(nextLastMeaningfulAt ? { lastMeaningfulAt: nextLastMeaningfulAt } : {}),
            ...(primaryValue ? { primaryEvidenceItemId: primaryValue } : {}),
          },
          ...(evidenceOids.length || clusterOids.length || alertOids.length
            ? {
                $addToSet: {
                  ...(evidenceOids.length ? { evidenceItemIds: { $each: evidenceOids } } : {}),
                  ...(clusterOids.length ? { clusterIds: { $each: clusterOids } } : {}),
                  ...(alertOids.length ? { alertIds: { $each: alertOids } } : {}),
                },
              }
            : {}),
          ...(shouldRecordMeaningful && meaningfulBeat
            ? {
                $push: {
                  updates: {
                    $each: [meaningfulBeat],
                    $slice: -COLD_START.developmentUpdateCap,
                  },
                },
              }
            : {}),
        },
        { new: true },
      )
      .exec();
    return updated ? this.serialize(updated) : null;
  }

  /** Single-LLM draft development path: merge by the same mergeScopeKey. */
  async upsertAuthoredByScope(input: AuthoredUpsertInput): Promise<AuthoredUpsertResult> {
    const mergeScopeKey = input.mergeScopeKey.trim().slice(0, 64);
    const existing = await this.findMergeCandidate(input.monitorId, mergeScopeKey);
    const severity = input.severity ?? 'medium';
    const title = input.title.trim().slice(0, 300);
    const summary = input.summary.trim().slice(0, 4000);
    if (!title || !summary) {
      throw new Error('authored_development_title_summary_required');
    }
    const mergeMode = input.mergeMode === 'evidence_only' ? 'evidence_only' : 'upsert_text';

    if (!existing) {
      const beat = toMeaningfulBeat({
        at: input.occurredAt,
        feedItemId: input.primaryEvidenceItemId,
        title,
      });
      const created = await this.upsertByScope({
        monitorId: input.monitorId,
        userId: input.userId,
        title,
        summary,
        rationale: input.rationale,
        whyItMatters: input.whyItMatters,
        watchNext: input.watchNext,
        structuredFact: input.structuredFact,
        severity,
        noveltyScore: input.noveltyScore,
        confidence: input.confidence,
        evidenceItemIds: input.evidenceItemIds,
        clusterIds: input.clusterIds,
        primaryEvidenceItemId: input.primaryEvidenceItemId,
        alertIds: input.alertIds,
        gateDecisionId: input.gateDecisionId,
        mergeScopeKey,
        occurredAt: input.occurredAt,
        timelineAt: input.timelineAt,
        timePrecision: input.timePrecision,
        locale: input.locale,
        lastMeaningfulAt: input.lastMeaningfulAt ?? input.occurredAt,
        updates: [beat],
      });
      return { development: created.development, created: true, textChanged: true };
    }

    const prevTitle = existing.title.trim();
    const prevSummary = existing.summary.trim();
    const textChanged =
      mergeMode === 'upsert_text' && (prevTitle !== title || prevSummary !== summary);

    const merged = await this.merge(existing.id, input.monitorId, {
      ...(mergeMode === 'upsert_text'
        ? {
            title,
            summary,
            severity,
            whyItMatters: input.whyItMatters,
            watchNext: input.watchNext,
            structuredFact: input.structuredFact,
          }
        : {}),
      rationale: input.rationale,
      ...(input.noveltyScore !== undefined ? { noveltyScore: input.noveltyScore } : {}),
      ...(input.confidence !== undefined ? { confidence: input.confidence } : {}),
      evidenceItemIds: input.evidenceItemIds,
      clusterIds: input.clusterIds,
      primaryEvidenceItemId: input.primaryEvidenceItemId,
      gateDecisionId: input.gateDecisionId,
      occurredAt: input.occurredAt,
      timelineAt: input.timelineAt,
      timePrecision: input.timePrecision,
      evidencePublishedAt: input.occurredAt,
      alertId: input.alertIds?.[0],
      ...(textChanged
        ? {
            recordMeaningfulUpdate: true,
            meaningfulBeat: toMeaningfulBeat({
              at: input.lastMeaningfulAt ?? input.occurredAt,
              feedItemId: input.primaryEvidenceItemId,
              title,
            }),
          }
        : {}),
    });
    if (!merged) {
      throw new Error('authored_development_merge_failed');
    }
    return { development: merged, created: false, textChanged };
  }

  async findMergeCandidate(
    monitorId: string,
    mergeScopeKey: string,
  ): Promise<DevelopmentListItem | null> {
    if (!Types.ObjectId.isValid(monitorId) || !mergeScopeKey.trim()) return null;
    const key = mergeScopeKey.trim().slice(0, 64);
    const monitorOid = new Types.ObjectId(monitorId);
    const byKey = await this.developmentModel
      .findOne({ monitorId: monitorOid, mergeScopeKey: key })
      .sort({ timelineAt: 1, _id: 1 })
      .lean()
      .exec();
    if (byKey) return this.serialize(byKey as Record<string, unknown>);
    if (!Types.ObjectId.isValid(key)) return null;
    const byCluster = await this.developmentModel
      .findOne({
        monitorId: monitorOid,
        clusterIds: new Types.ObjectId(key),
      })
      .sort({ timelineAt: 1, _id: 1 })
      .lean()
      .exec();
    return byCluster ? this.serialize(byCluster as Record<string, unknown>) : null;
  }

  /** Hot-path edit catalog: timelineAt newest → oldest, hard cap catalogCap */
  async listForEditorCatalog(
    monitorId: string,
    limit = 120,
  ): Promise<DevelopmentListItem[]> {
    if (!Types.ObjectId.isValid(monitorId)) return [];
    const cap = Math.min(Math.max(Math.floor(limit) || 120, 1), 120);
    const rows = await this.developmentModel
      .find({ monitorId: new Types.ObjectId(monitorId) })
      .sort({ timelineAt: -1, _id: -1 })
      .limit(cap)
      .lean()
      .exec();
    return rows.map((r) => this.serialize(r as Record<string, unknown>));
  }

  /** Whole-window consolidate scan after cold start completes (time ascending) */
  async listForConsolidate(monitorId: string, limit = 120): Promise<DevelopmentListItem[]> {
    if (!Types.ObjectId.isValid(monitorId)) return [];
    const cap = Math.min(Math.max(Math.floor(limit) || 120, 1), 300);
    const rows = await this.developmentModel
      .find({ monitorId: new Types.ObjectId(monitorId) })
      .sort({ timelineAt: 1, _id: 1 })
      .limit(cap)
      .lean()
      .exec();
    return rows.map((r) => this.serialize(r as Record<string, unknown>));
  }

  async deleteById(developmentId: string, monitorId: string): Promise<boolean> {
    if (!Types.ObjectId.isValid(developmentId) || !Types.ObjectId.isValid(monitorId)) {
      return false;
    }
    const res = await this.developmentModel
      .deleteOne({
        _id: new Types.ObjectId(developmentId),
        monitorId: new Types.ObjectId(monitorId),
      })
      .exec();
    return (res.deletedCount ?? 0) > 0;
  }

  /** After backfill, write first current state: pick recent development and evidence ids by time. */
  async listForBaselineRewrite(
    monitorId: string,
    limit = 20,
  ): Promise<
    Array<{
      title: string;
      summary: string;
      occurredAt: Date | null;
      evidenceItemIds: string[];
    }>
  > {
    if (!Types.ObjectId.isValid(monitorId)) return [];
    const take = Math.min(Math.max(limit, 1), 40);
    const rows = await this.developmentModel
      .find({ monitorId: new Types.ObjectId(monitorId) })
      .sort({ timelineAt: -1 })
      .limit(take)
      .select({ title: 1, summary: 1, occurredAt: 1, evidenceItemIds: 1 })
      .lean()
      .exec();
    return rows.map((r) => ({
      title: String(r.title ?? '').slice(0, 200),
      summary: String(r.summary ?? '').slice(0, 400),
      occurredAt: r.occurredAt instanceof Date ? r.occurredAt : null,
      evidenceItemIds: Array.isArray(r.evidenceItemIds)
        ? r.evidenceItemIds.map((id) => String(id))
        : [],
    }));
  }

  async listLatestActivityAtForMonitors(
    monitorIds: string[],
  ): Promise<Map<string, string>> {
    const oids = [
      ...new Set(
        monitorIds.map((id) => String(id ?? '').trim()).filter((id) => Types.ObjectId.isValid(id)),
      ),
    ].map((id) => new Types.ObjectId(id));
    const out = new Map<string, string>();
    if (!oids.length) return out;
    const found = await this.developmentModel
      .aggregate<{ _id: Types.ObjectId; at: Date }>([
        { $match: { monitorId: { $in: oids } } },
        {
          $addFields: {
            _activityAt: { $ifNull: ['$lastMeaningfulAt', '$timelineAt'] },
          },
        },
        { $sort: { _activityAt: -1, _id: -1 } },
        { $group: { _id: '$monitorId', at: { $first: '$_activityAt' } } },
      ])
      .exec();
    for (const row of found) {
      if (!(row.at instanceof Date) || Number.isNaN(row.at.getTime())) continue;
      out.set(String(row._id), row.at.toISOString());
    }
    return out;
  }

  /**
   * Lightweight recent developments (Heng / prompt use): timelineAt descending; no source hydrate.
   * Excludes full evidence images and localization (caller localizes title/summary as needed).
   */
  async listRecentForPrompt(
    monitorId: string,
    opts?: { limit?: number; recentHours?: number },
  ): Promise<
    Array<{
      id: string;
      title: string;
      summary: string;
      severity: string;
      type: string;
      timelineAt: string | null;
      timePrecision: string;
      lastMeaningfulAt: string | null;
      whyItMatters: string;
      locale: string;
    }>
  > {
    if (!Types.ObjectId.isValid(monitorId)) return [];
    const limit = Math.min(Math.max(opts?.limit ?? 5, 1), 15);
    const filter: Record<string, unknown> = {
      monitorId: new Types.ObjectId(monitorId),
    };
    if (opts?.recentHours && opts.recentHours > 0) {
      filter.timelineAt = {
        $gte: new Date(Date.now() - opts.recentHours * 3600_000),
      };
    }
    const rows = await this.developmentModel
      .find(filter)
      .sort({ timelineAt: -1, _id: -1 })
      .limit(limit)
      .select({
        title: 1,
        summary: 1,
        severity: 1,
        type: 1,
        timelineAt: 1,
        timePrecision: 1,
        lastMeaningfulAt: 1,
        whyItMatters: 1,
        locale: 1,
      })
      .lean()
      .exec();
    return rows.map((r) => ({
      id: String(r._id),
      title: String(r.title ?? '').slice(0, 200),
      summary: String(r.summary ?? '').slice(0, 400),
      severity: String(r.severity ?? 'medium'),
      type: String(r.type ?? 'update'),
      timelineAt: r.timelineAt instanceof Date ? r.timelineAt.toISOString() : null,
      timePrecision: String(r.timePrecision ?? 'instant'),
      lastMeaningfulAt:
        r.lastMeaningfulAt instanceof Date ? r.lastMeaningfulAt.toISOString() : null,
      whyItMatters: String(r.whyItMatters ?? '').slice(0, 240),
      locale: String(r.locale ?? '').trim(),
    }));
  }

  async listInPeriod(
    monitorId: string,
    periodStart: Date,
    periodEnd: Date,
    limit = 40,
  ): Promise<
    Array<{
      id: string;
      title: string;
      summary: string;
      type?: string;
      severity?: string;
      occurredAt: Date | null;
      timelineAt: Date | null;
      evidenceItemIds: string[];
      structuredFact: Record<string, unknown> | null;
    }>
  > {
    if (!Types.ObjectId.isValid(monitorId)) return [];
    const take = Math.min(Math.max(limit, 1), 80);
    const rows = await this.developmentModel
      .find({
        monitorId: new Types.ObjectId(monitorId),
        timelineAt: { $gte: periodStart, $lt: periodEnd },
      })
      .sort({ timelineAt: -1 })
      .limit(take)
      .select({
        title: 1,
        summary: 1,
        type: 1,
        severity: 1,
        occurredAt: 1,
        timelineAt: 1,
        evidenceItemIds: 1,
        structuredFact: 1,
      })
      .lean()
      .exec();
    return rows.map((r) => ({
      id: String(r._id),
      title: String(r.title ?? ''),
      summary: String(r.summary ?? ''),
      type: String(r.type ?? 'update'),
      severity: String(r.severity ?? 'medium'),
      occurredAt: r.occurredAt instanceof Date ? r.occurredAt : null,
      timelineAt: r.timelineAt instanceof Date ? r.timelineAt : null,
      evidenceItemIds: Array.isArray(r.evidenceItemIds)
        ? r.evidenceItemIds.map((id) => String(id))
        : [],
      structuredFact: (r.structuredFact as Record<string, unknown> | null) ?? null,
    }));
  }

  async countInPeriod(
    monitorId: string,
    periodStart: Date,
    periodEnd: Date,
  ): Promise<{ count: number; maxSeverity: 'low' | 'medium' | 'high' | 'critical' | null }> {
    if (!Types.ObjectId.isValid(monitorId)) return { count: 0, maxSeverity: null };
    const rows = await this.developmentModel
      .aggregate<{ count: number; severities: string[] }>([
        {
          $match: {
            monitorId: new Types.ObjectId(monitorId),
            timelineAt: { $gte: periodStart, $lt: periodEnd },
          },
        },
        { $group: { _id: null, count: { $sum: 1 }, severities: { $addToSet: '$severity' } } },
      ])
      .exec();
    const row = rows[0];
    if (!row) return { count: 0, maxSeverity: null };
    const order = ['critical', 'high', 'medium', 'low'] as const;
    const maxSeverity = order.find((s) => row.severities.includes(s)) ?? null;
    return { count: row.count, maxSeverity };
  }

  async listForMonitor(
    monitorId: string,
    opts?: {
      page?: number;
      pageSize?: number;
      recentHours?: number;
    },
  ): Promise<{ items: DevelopmentListItem[]; total: number; page: number; pageSize: number }> {
    const page = Math.max(1, opts?.page ?? 1);
    const pageSize = Math.min(50, Math.max(1, opts?.pageSize ?? 20));
    if (!Types.ObjectId.isValid(monitorId)) {
      return { items: [], total: 0, page, pageSize };
    }
    const monitorOid = new Types.ObjectId(monitorId);
    const since =
      opts?.recentHours && opts.recentHours > 0
        ? new Date(Date.now() - opts.recentHours * 3600_000)
        : null;
    const filter: Record<string, unknown> = { monitorId: monitorOid };
    if (since) filter.timelineAt = { $gte: since };
    const [total, found] = await Promise.all([
      this.developmentModel.countDocuments(filter).exec(),
      this.developmentModel
        .find(filter)
        .sort({ timelineAt: -1, _id: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean()
        .exec(),
    ]);
    const items = (found as Record<string, unknown>[]).map((r) => this.serialize(r));
    await this.hydrateLastMeaningfulAt(monitorId, items);
    await this.hydratePrimarySources(items);
    return {
      items,
      total,
      page,
      pageSize,
    };
  }

  /**
   * Home cross-monitor developments: same as monitor timeline — cross-sort by activity stamp descending
   * (max(lastMeaningfulAt, occurredAt, timelineAt)); cursor is activityAt + _id.
   * Returns limit+1 rows for caller hasMore. Does not run hydrateLastMeaningfulAt.
   */
  async listForUserHomeFeed(
    monitorIds: string[],
    recentHours: number,
    opts?: {
      limit?: number;
      cursorActivityAt?: Date;
      cursorId?: string;
    },
  ): Promise<DevelopmentListItem[]> {
    const hours = Math.min(2160, Math.max(1, Math.floor(Number(recentHours)) || 2160));
    const limit = Math.min(50, Math.max(1, Math.floor(Number(opts?.limit)) || 20));
    const oids = [
      ...new Set(
        monitorIds.map((id) => String(id ?? '').trim()).filter((id) => Types.ObjectId.isValid(id)),
      ),
    ].map((id) => new Types.ObjectId(id));
    if (!oids.length) return [];
    const since = new Date(Date.now() - hours * 3600_000);
    const cursorAt = opts?.cursorActivityAt;
    const cursorIdRaw = String(opts?.cursorId ?? '').trim();
    const activityField = {
      $max: ['$lastMeaningfulAt', '$occurredAt', '$timelineAt'],
    };
    const pipeline: PipelineStage[] = [
      { $match: { monitorId: { $in: oids } } },
      { $addFields: { _activityAt: activityField } },
      {
        $match:
          cursorAt instanceof Date &&
          !Number.isNaN(cursorAt.getTime()) &&
          Types.ObjectId.isValid(cursorIdRaw)
            ? {
                $and: [
                  { _activityAt: { $gte: since } },
                  {
                    $or: [
                      { _activityAt: { $lt: cursorAt } },
                      {
                        _activityAt: cursorAt,
                        _id: { $lt: new Types.ObjectId(cursorIdRaw) },
                      },
                    ],
                  },
                ],
              }
            : { _activityAt: { $gte: since } },
      },
      { $sort: { _activityAt: -1, _id: -1 } },
      { $limit: limit + 1 },
    ];
    const found = await this.developmentModel.aggregate(pipeline).exec();
    const items = (found as Record<string, unknown>[]).map((r) => this.serialize(r));
    await this.hydratePrimarySources(items);
    return items;
  }

  /**
   * One latest development per monitor (by lastMeaningfulAt / timelineAt, same as list sort=updated).
   * Single aggregate for GET /monitors?includePreview=1.
   */
  async listLatestPerMonitor(
    monitorIds: string[],
    recentHours: number,
  ): Promise<Map<string, DevelopmentListItem>> {
    const hours = Math.max(1, Math.floor(Number(recentHours)) || 24);
    const oids = [
      ...new Set(
        monitorIds.map((id) => String(id ?? '').trim()).filter((id) => Types.ObjectId.isValid(id)),
      ),
    ].map((id) => new Types.ObjectId(id));
    if (!oids.length) return new Map();
    const since = new Date(Date.now() - hours * 3600_000);
    const found = await this.developmentModel
      .aggregate<{ doc: Record<string, unknown> }>([
        { $match: { monitorId: { $in: oids } } },
        {
          $addFields: {
            _activityAt: { $ifNull: ['$lastMeaningfulAt', '$timelineAt'] },
          },
        },
        { $match: { _activityAt: { $gte: since } } },
        { $sort: { _activityAt: -1, _id: -1 } },
        { $group: { _id: '$monitorId', doc: { $first: '$$ROOT' } } },
      ])
      .exec();
    const items = found.map((row) => this.serialize(row.doc));
    await this.hydratePrimarySources(items);
    const byMonitor = new Map<string, DevelopmentListItem>();
    for (const item of items) {
      byMonitor.set(item.monitorId, item);
    }
    return byMonitor;
  }

  async listByIds(monitorId: string, ids: string[]): Promise<DevelopmentListItem[]> {
    if (!Types.ObjectId.isValid(monitorId)) return [];
    const oids = [...new Set(ids.map((id) => String(id ?? '').trim()).filter((id) => Types.ObjectId.isValid(id)))].map(
      (id) => new Types.ObjectId(id),
    );
    if (!oids.length) return [];
    const rows = await this.developmentModel
      .find({
        monitorId: new Types.ObjectId(monitorId),
        _id: { $in: oids },
      })
      .lean()
      .exec();
    const byId = new Map(rows.map((r) => [String(r._id), r] as const));
    const items = oids
      .map((oid) => byId.get(String(oid)))
      .filter((r): r is NonNullable<typeof r> => Boolean(r))
      .map((r) => this.serialize(r as Record<string, unknown>));
    await this.hydrateLastMeaningfulAt(monitorId, items);
    await this.hydratePrimarySources(items);
    return items;
  }

  async getOne(monitorId: string, developmentId: string): Promise<DevelopmentListItem | null> {
    if (!Types.ObjectId.isValid(monitorId) || !Types.ObjectId.isValid(developmentId)) {
      return null;
    }
    const row = await this.developmentModel
      .findOne({
        _id: new Types.ObjectId(developmentId),
        monitorId: new Types.ObjectId(monitorId),
      })
      .lean()
      .exec();
    return row ? this.serialize(row as Record<string, unknown>) : null;
  }

  /** Public share: read by developmentId only (no auth; orchestrated by share landing). */
  async getById(developmentId: string): Promise<DevelopmentListItem | null> {
    if (!Types.ObjectId.isValid(developmentId)) return null;
    const row = await this.developmentModel
      .findById(new Types.ObjectId(developmentId))
      .lean()
      .exec();
    if (!row) return null;
    const item = this.serialize(row as Record<string, unknown>);
    await this.hydratePrimarySources([item]);
    return item;
  }

  /** Public share: evidence title list (no original text / no links). */
  async listFeedItemTitles(ids: string[], limit = 8): Promise<string[]> {
    if (!this.feedItemModel) return [];
    const max = Math.min(20, Math.max(1, Math.floor(limit) || 8));
    const oids = [
      ...new Set(
        ids.map((id) => String(id ?? '').trim()).filter((id) => Types.ObjectId.isValid(id)),
      ),
    ]
      .slice(0, max)
      .map((id) => new Types.ObjectId(id));
    if (!oids.length) return [];
    const rows = await this.feedItemModel
      .find({ _id: { $in: oids } })
      .select({ title: 1 })
      .lean()
      .exec();
    const byId = new Map(
      rows.map((r) => [String((r as { _id?: unknown })._id ?? ''), String((r as { title?: unknown }).title ?? '').trim()] as const),
    );
    return oids
      .map((oid) => byId.get(String(oid)) ?? '')
      .filter((title) => Boolean(title));
  }

  /**
   * Notification deep link: prefer Alert.developmentId (set on wake; still points to keeper after merge),
   * then fall back to developments.alertIds (often missed on the hot path).
   */
  async findByAlertId(monitorId: string, alertId: string): Promise<DevelopmentListItem | null> {
    if (!Types.ObjectId.isValid(monitorId) || !Types.ObjectId.isValid(alertId)) {
      return null;
    }
    const monitorOid = new Types.ObjectId(monitorId);
    const alertOid = new Types.ObjectId(alertId);

    const alert = await this.alertModel
      .findOne({ _id: alertOid, monitorId: monitorOid })
      .select({ developmentId: 1, publishedAt: 1 })
      .lean()
      .exec();
    const developmentId = alert?.developmentId ? String(alert.developmentId) : '';
    let item: DevelopmentListItem | null = null;
    if (developmentId && Types.ObjectId.isValid(developmentId)) {
      item = await this.getOne(monitorId, developmentId);
    }
    if (!item) {
      const row = await this.developmentModel
        .findOne({
          monitorId: monitorOid,
          alertIds: alertOid,
        })
        .sort({ timelineAt: -1 })
        .lean()
        .exec();
      item = row ? this.serialize(row as Record<string, unknown>) : null;
    }
    if (!item) return null;
    fillLastMeaningfulAtIfMissing(item, isoFromUnknown(alert?.publishedAt));
    await this.hydrateLastMeaningfulAt(monitorId, [item]);
    await this.hydratePrimarySources([item]);
    return item;
  }

  async attachAlertId(developmentId: string, alertId: string): Promise<void> {
    if (!Types.ObjectId.isValid(developmentId) || !Types.ObjectId.isValid(alertId)) return;
    await this.developmentModel
      .updateOne(
        { _id: new Types.ObjectId(developmentId) },
        { $addToSet: { alertIds: new Types.ObjectId(alertId) } },
      )
      .exec();
  }

  /** Development count within the time window (by timelineAt) */
  async countInWindow(monitorId: string, recentHours: number): Promise<number> {
    if (!Types.ObjectId.isValid(monitorId) || !(recentHours > 0)) return 0;
    const filter: Record<string, unknown> = {
      monitorId: new Types.ObjectId(monitorId),
      timelineAt: { $gte: new Date(Date.now() - recentHours * 3600_000) },
    };
    return this.developmentModel.countDocuments(filter).exec();
  }

  /**
   * Morning report: cross-monitor developments in the window sorted by timelineAt descending (same primary stamp as monitor timeline, not home-feed activityAt).
   * `since` is usually the UTC instant of the user's local day 00:00. Hard cap prevents one scan from blowing up.
   */
  async listForMorningBriefing(
    monitorIds: string[],
    since: Date,
    opts?: { limit?: number },
  ): Promise<DevelopmentListItem[]> {
    const limit = Math.min(200, Math.max(1, Math.floor(Number(opts?.limit)) || 200));
    const oids = [
      ...new Set(
        monitorIds.map((id) => String(id ?? '').trim()).filter((id) => Types.ObjectId.isValid(id)),
      ),
    ].map((id) => new Types.ObjectId(id));
    if (!oids.length) return [];
    const sinceAt =
      since instanceof Date && Number.isFinite(since.getTime())
        ? since
        : new Date(Date.now() - 24 * 3600_000);
    const found = await this.developmentModel
      .find({
        monitorId: { $in: oids },
        timelineAt: { $gte: sinceAt },
      })
      .sort({ timelineAt: -1, _id: -1 })
      .limit(limit)
      .lean()
      .exec();
    return (found as Record<string, unknown>[]).map((r) => this.serialize(r));
  }

  /** Total development count for the monitor (activate baseline) */
  async countForMonitor(monitorId: string): Promise<number> {
    if (!Types.ObjectId.isValid(monitorId)) return 0;
    return this.developmentModel
      .countDocuments({ monitorId: new Types.ObjectId(monitorId) })
      .exec();
  }

  /** Whether this feedItem is already development evidence (create baseline or prior wake), to avoid writing cards twice */
  async hasEvidenceItem(monitorId: string, feedItemId: string): Promise<boolean> {
    if (!Types.ObjectId.isValid(monitorId) || !Types.ObjectId.isValid(feedItemId)) return false;
    const hit = await this.developmentModel
      .exists({
        monitorId: new Types.ObjectId(monitorId),
        evidenceItemIds: new Types.ObjectId(feedItemId),
      })
      .exec();
    return Boolean(hit);
  }

  async getOneOrThrow(monitorId: string, developmentId: string): Promise<DevelopmentListItem> {
    const row = await this.getOne(monitorId, developmentId);
    if (!row) {
      throw new NotFoundException(this.i18n.t('error.monitor_not_found'));
    }
    await this.hydrateLastMeaningfulAt(monitorId, [row]);
    await this.hydratePrimarySources([row]);
    return row;
  }


  /**
   * User read path: batch-fill source name, avatar, and evidence images from primary evidence. No Mongo writeback.
   */
  private async hydratePrimarySources(items: DevelopmentListItem[]): Promise<void> {
    if (!this.feedItemModel || !this.sourceModel || !items.length) return;
    const feedIds = items.flatMap((item) => {
      const primary = item.primaryEvidenceItemId || '';
      const rest = item.evidenceItemIds ?? [];
      return [primary, ...rest].filter((id) => Types.ObjectId.isValid(id));
    });
    if (!feedIds.length) return;
    const resolveAvatarUrl = (key: string | null): string | null =>
      key && this.storage?.isEnabled() ? this.storage.publicUrl(key) : null;
    const publicEvidenceUrl = this.storage?.isEnabled()
      ? (key: string) => this.storage!.publicUrl(key)
      : null;
    const meta = await loadSourceMetaByFeedItemIds(
      this.feedItemModel,
      this.sourceModel,
      resolveAvatarUrl,
      feedIds,
    );
    for (const item of items) {
      const orderedFeedIds = [
        item.primaryEvidenceItemId || '',
        ...(item.evidenceItemIds ?? []),
      ].filter((id) => Types.ObjectId.isValid(id));
      const seen = new Set<string>();
      const seenImageFeed = new Set<string>();
      const previews: NonNullable<DevelopmentListItem['sourcePreviews']> = [];
      const evidenceImages: NonNullable<DevelopmentListItem['evidenceImages']> = [];
      for (const fid of orderedFeedIds) {
        const row = meta.get(fid);
        if (!row) continue;
        if (row.sourceId && !seen.has(row.sourceId)) {
          seen.add(row.sourceId);
          previews.push({
            sourceId: row.sourceId,
            displayName: row.displayName,
            avatarUrl: row.avatarUrl,
          });
        }
        if (evidenceImages.length < 3 && !seenImageFeed.has(fid)) {
          const fromStorage = Boolean(String(row.imageKey ?? '').trim());
          const url = resolveEvidenceDisplayImageUrl(row.imageKey, row.imageUrl, publicEvidenceUrl);
          if (url && isDisplayableEvidenceImageUrl(url, { fromStorage })) {
            seenImageFeed.add(fid);
            evidenceImages.push({ feedItemId: fid, url });
          }
        }
      }
      const primaryId =
        item.primaryEvidenceItemId && Types.ObjectId.isValid(item.primaryEvidenceItemId)
          ? item.primaryEvidenceItemId
          : '';
      const primaryRow = primaryId ? meta.get(primaryId) : undefined;
      if (primaryRow && (primaryRow.title || primaryRow.link)) {
        item.primaryEvidence = {
          feedItemId: primaryId,
          title: primaryRow.title,
          link: primaryRow.link,
        };
      }
      if (evidenceImages.length) item.evidenceImages = evidenceImages;
      if (!previews.length) continue;
      item.sourcePreviews = previews;
      const primary = previews[0];
      if (primary.displayName) item.primarySourceDisplayName = primary.displayName;
      item.primarySourceAvatarUrl = primary.avatarUrl;
    }
  }

  /**
   * User read path: when DB lacks lastMeaningfulAt, fill the response with the latest realtime Alert publishedAt.
   * No Mongo writeback. Hot-path getOne / edit catalog does not use this.
   */
  private async hydrateLastMeaningfulAt(
    monitorId: string,
    items: DevelopmentListItem[],
  ): Promise<void> {
    const missing = items.filter((item) => !item.lastMeaningfulAt && Types.ObjectId.isValid(item.id));
    if (!missing.length || !Types.ObjectId.isValid(monitorId)) return;

    const monitorOid = new Types.ObjectId(monitorId);
    const developmentOids = missing.map((item) => new Types.ObjectId(item.id));
    const grouped = await this.alertModel
      .aggregate<{ _id: Types.ObjectId; lastAt: Date }>([
        {
          $match: {
            monitorId: monitorOid,
            developmentId: { $in: developmentOids },
            notificationMode: { $ne: 'historical_backfill' },
          },
        },
        { $group: { _id: '$developmentId', lastAt: { $max: '$publishedAt' } } },
      ])
      .exec();
    const byDevelopmentId = new Map<string, string>();
    for (const row of grouped) {
      const iso = isoFromUnknown(row.lastAt);
      if (iso) byDevelopmentId.set(String(row._id), iso);
    }
    for (const item of missing) {
      fillLastMeaningfulAtIfMissing(item, byDevelopmentId.get(item.id) ?? null);
    }

    const stillMissing = missing.filter((item) => !item.lastMeaningfulAt);
    if (!stillMissing.length) return;

    const alertOids = toObjectIds(stillMissing.flatMap((item) => item.alertIds));
    if (!alertOids.length) return;
    const fallbackAlerts = await this.alertModel
      .find({
        _id: { $in: alertOids },
        monitorId: monitorOid,
        notificationMode: { $ne: 'historical_backfill' },
      })
      .select({ publishedAt: 1 })
      .lean()
      .exec();
    const publishedByAlertId = new Map<string, string>();
    for (const row of fallbackAlerts) {
      const iso = isoFromUnknown(row.publishedAt);
      if (iso) publishedByAlertId.set(String(row._id), iso);
    }
    for (const item of stillMissing) {
      let best: string | null = null;
      let bestMs = 0;
      for (const alertId of item.alertIds) {
        const iso = publishedByAlertId.get(alertId);
        if (!iso) continue;
        const ms = Date.parse(iso);
        if (!Number.isFinite(ms) || ms <= bestMs) continue;
        bestMs = ms;
        best = iso;
      }
      fillLastMeaningfulAtIfMissing(item, best);
    }
  }

  async getByAlertIdOrThrow(monitorId: string, alertId: string): Promise<DevelopmentListItem> {
    const row = await this.findByAlertId(monitorId, alertId);
    if (!row) {
      throw new NotFoundException(this.i18n.t('error.monitor_not_found'));
    }
    return row;
  }
}

function toMeaningfulBeat(input: {
  at: Date;
  feedItemId?: string | null;
  title: string;
}): { at: Date; feedItemId: Types.ObjectId | null; title: string } {
  const id = String(input.feedItemId ?? '').trim();
  return {
    at: input.at,
    feedItemId: Types.ObjectId.isValid(id) ? new Types.ObjectId(id) : null,
    title: input.title.trim().slice(0, 80),
  };
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0.5;
  return Math.min(1, Math.max(0, n));
}

function toIso(value: unknown): string {
  if (!value) return new Date(0).toISOString();
  const d = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(d.getTime()) ? new Date(0).toISOString() : d.toISOString();
}

function toIdList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((x) => String(x)).filter((x) => Types.ObjectId.isValid(x));
}

function toObjectIds(ids: string[]): Types.ObjectId[] {
  return uniqueObjectIds(
    ids.filter((id) => Types.ObjectId.isValid(id)).map((id) => new Types.ObjectId(id)),
  );
}

function uniqueObjectIds(ids: Types.ObjectId[]): Types.ObjectId[] {
  const seen = new Set<string>();
  const out: Types.ObjectId[] = [];
  for (const id of ids) {
    const key = String(id);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(id);
  }
  return out;
}
