import { Injectable, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { FeedItem, FeedItemDocument } from '../../feed-items/schemas/feed-item.schema';
import { Source, SourceDocument } from '../../sources/schemas/source.schema';
import { AlertsService } from './alerts.service';
import { VectorStoreService } from '../../vector-store/vector-store.service';
import {
  resolveAuthorDevelopmentSkipReason,
  type FeedItemSocialMeta,
} from '../../feed-items/feed-social-classification.util';
import { resolveRefObjectId } from '../../../common/utils/mongoose.utils';
import { LoggerService } from '../../logger';
import { UserPreferencesService } from '../../users/user-preferences.service';
import type { AlertNotificationMode, AlertReasonCode } from './schemas/monitor-alert.schema';
import {
  GateDecisionService,
  type GateDecisionStageInput,
} from './gate-decision.service';
import { GATE_STAGE_NAMES } from './schemas/monitor-gate-decision.schema';
import {
  AuthorDevelopmentService,
  type AuthorDevelopmentResult,
} from './author-development.service';
import { resolveEffectiveAlertNotificationMode } from './alert-notification-mode.util';
import { resolveCreationHistoryIntelSkip } from './creation-history-intel.util';
import { normalizeTopicScope } from '../../monitors/topic-scope.util';
import { resolveAdmissionTerms } from '../../monitors/monitor-semantic.util';
import { normalizeMonitorJudge } from '../../monitors/monitor-judge.util';
import { decideAdmission } from './admission.util';
import { computeUrgencyScore, type UrgencyScoreResult } from './urgency-score';
import { normalizeMinCosine } from '../../monitors/monitor-match.util';
import { AlertFanoutService } from './alert-fanout.service';
import {
  MonitorCandidateRecallService,
  type MonitorCandidate,
} from './monitor-candidate-recall.service';
import { DevelopmentsService } from '../developments/developments.service';
import { DevelopmentsLocalizeJobService } from '../developments/developments-localize-job.service';
import { AlertNotificationService } from './alert-notification.service';
import type { DevelopmentSeverity } from '../developments/schemas/monitor-development.schema';
import { COLD_START } from './cold-start.defaults';
import { isOlderThanHours } from '../../feed-items/item-age.util';
import { buildEditorEvidencePack } from './development-evidence-pack.util';
import {
  selectCardEvidenceBriefs,
  type CardEvidenceBrief,
} from './card-evidence-brief.util';
import {
  resolveAuthorAttachTarget,
  resolveAuthoredMergeMode,
  type AuthorAttachSource,
} from './author-attach.util';
import { findSameClaimAttachTarget } from './same-claim-attach.util';
import { computeDevelopmentQualityScores } from './development-quality-score.util';
import {
  ATTACH_VECTOR_SHADOW,
  pickAttachVectorShadowHit,
} from './attach-vector-shadow.util';
import {
  RetryableIntelError,
  isRetryableIntelError,
} from './retryable-intel.error';
import {
  isEmailOnDevelopmentUpdateEnabled,
  resolveWakeNotifyPlan,
} from './wake-notify-plan.util';
import { JobSchedulerService } from '../../job-center/job-scheduler.service';

const [GATE_STAGE_ADMISSION, GATE_STAGE_LLM] = GATE_STAGE_NAMES;

function uniqValidObjectIds(ids: Array<string | null | undefined>): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of ids) {
    const id = String(raw ?? '').trim();
    if (!Types.ObjectId.isValid(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

export type EvaluateAlertParams = {
  feedItemId: string;
  sourceId: string;
  clusterId: string;
  notificationMode?: AlertNotificationMode;
  /** Evaluate only the specified monitor(s) (bootstrap); default = all ready monitors bound to this source */
  monitorIds?: string[];
  /** Cold-start near-duplicate fold group members (including representative); merged into development evidence on wake */
  extraEvidenceItemIds?: string[];
  extraClusterIds?: string[];
  /**
   * item.ready hot path may pass a preloaded item (prefer populate sourceId.displayName),
   * to avoid a second findById inside evaluate.
   */
  feedItem?: FeedItemDocument;
  /** item.ready hot path may pass a pre-fetched item vector to avoid a second Qdrant retrieve */
  itemVec?: number[];
};

@Injectable()
export class AlertEvaluateService {
  private readonly logger: LoggerService;

  constructor(
    @InjectModel(FeedItem.name) private readonly feedItemModel: Model<FeedItemDocument>,
    @InjectModel(Source.name) private readonly sourceModel: Model<SourceDocument>,
    private readonly vectorStore: VectorStoreService,
    private readonly alerts: AlertsService,
    private readonly decisions: GateDecisionService,
    private readonly authorDevelopment: AuthorDevelopmentService,
    private readonly developments: DevelopmentsService,
    private readonly alertNotify: AlertNotificationService,
    private readonly alertFanout: AlertFanoutService,
    private readonly candidateRecall: MonitorCandidateRecallService,
    private readonly localizeJob: DevelopmentsLocalizeJobService,
    private readonly userPreferences: UserPreferencesService,
    loggerService: LoggerService,
    @Optional() private readonly scheduler?: JobSchedulerService,
  ) {
    this.logger = loggerService.createLogger(AlertEvaluateService.name);
  }

  /**
   * BoundSource monitor set → Admission → identity LLM (skippable) → incremental gate (attached cards only) → authorDevelopment → Alert / drop.
   */
  async evaluateItem(params: EvaluateAlertParams): Promise<{
    matched: number;
    alertsCreated: number;
    dropped: number;
    evaluatedMonitorCount: number;
  }> {
    const { feedItemId, sourceId, clusterId } = params;
    const notificationMode = params.notificationMode ?? 'realtime';

    const item =
      params.feedItem ??
      (await this.feedItemModel
        .findById(feedItemId)
        .populate({ path: 'sourceId', select: 'displayName' })
        .exec());
    if (!item) {
      this.logger.debug(`event=alert_eval_skip feedItemId=${feedItemId} reason=item_not_found`);
      return {
        matched: 0,
        alertsCreated: 0,
        dropped: 0,
        evaluatedMonitorCount: 0,
      };
    }

    const publishedAt =
      item.publishedAt instanceof Date ? item.publishedAt : new Date(item.publishedAt ?? Date.now());
    const timePrecision =
      (item as { timePrecision?: string }).timePrecision === 'day' ? 'day' : 'instant';
    if (isOlderThanHours(publishedAt, new Date(), COLD_START.historyHours)) {
      this.logger.debug(`event=alert_eval_skip feedItemId=${feedItemId} reason=stale_out_of_window`);
      return {
        matched: 0,
        alertsCreated: 0,
        dropped: 0,
        evaluatedMonitorCount: 0,
      };
    }

    const socialMeta = item.social as Partial<FeedItemSocialMeta> | null | undefined;
    const itemSourceOid = resolveRefObjectId(item.sourceId, sourceId);
    const sourceDisplayName =
      item.sourceId &&
      typeof item.sourceId === 'object' &&
      'displayName' in (item.sourceId as object)
        ? String((item.sourceId as { displayName?: string }).displayName ?? '')
        : '';

    const socialSourceMissingMeta =
      !socialMeta &&
      !!(await this.sourceModel.exists({
        _id: itemSourceOid,
        kind: 'social',
        enabled: true,
        $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }],
      }));

    let matched = 0;
    let alertsCreated = 0;
    let dropped = 0;

    const title = String(item.title ?? '');
    const summary = String(item.summary ?? '');
    const rawIngestedAt = (item as { createdAt?: Date | string }).createdAt;
    const itemIngestedAt =
      rawIngestedAt instanceof Date
        ? rawIngestedAt
        : rawIngestedAt
          ? new Date(rawIngestedAt)
          : null;

    const itemVec =
      params.itemVec && params.itemVec.length > 0
        ? params.itemVec
        : await this.vectorStore.getFeedItemVector(feedItemId);
    const candidates = await this.candidateRecall.recall({
      sourceId,
      monitorIds: params.monitorIds,
    });

    const monitorVecById =
      candidates.length > 0
        ? await this.vectorStore.getMonitorVectors(candidates.map((candidate) => String(candidate.monitor._id)))
        : new Map<string, number[]>();

    const sharedMeta = {
      feedItemId,
      sourceId,
      clusterId: clusterId || null,
      itemTitle: title,
      itemPublishedAt: publishedAt,
      sourceDisplayName,
    };

    const retryableMonitorIds: string[] = [];
    for (const candidate of candidates) {
      const m = candidate.monitor;
      const monitorId = String(m._id);
      try {
        const outcome = await this.evaluateCandidate({
          candidate,
          feedItemId,
          sourceId,
          clusterId,
          notificationMode,
          title,
          summary,
          publishedAt,
          timePrecision,
          itemIngestedAt,
          sourceDisplayName,
          socialMeta,
          socialSourceMissingMeta,
          itemVec,
          monitorVecById,
          sharedMeta,
          extraEvidenceItemIds: params.extraEvidenceItemIds,
          extraClusterIds: params.extraClusterIds,
        });
        matched += outcome.matched;
        alertsCreated += outcome.alertsCreated;
        dropped += outcome.dropped;
      } catch (err) {
        retryableMonitorIds.push(monitorId);
        const msg = err instanceof Error ? err.message : String(err);
        if (isRetryableIntelError(err)) {
          this.logger.warn(
            `event=alert_eval_monitor_retry monitorId=${monitorId} feedItemId=${feedItemId} err=${msg}`,
          );
        } else {
          this.logger.error(
            `event=alert_eval_monitor_isolated monitorId=${monitorId} feedItemId=${feedItemId} err=${msg}`,
          );
        }
      }
    }

    if (retryableMonitorIds.length) {
      throw new RetryableIntelError(
        `intel_monitor_eval_retry feedItemId=${feedItemId} monitors=${retryableMonitorIds.join(',')}`,
        'monitor_eval',
        {
          failedMonitorIds: retryableMonitorIds,
          completedMonitorCount: candidates.length - retryableMonitorIds.length,
          evaluatedMonitorCount: candidates.length,
          matched,
          alertsCreated,
          dropped,
        },
      );
    }

    return {
      matched,
      alertsCreated,
      dropped,
      evaluatedMonitorCount: candidates.length,
    };
  }

  private async evaluateCandidate(params: {
    candidate: MonitorCandidate;
    feedItemId: string;
    sourceId: string;
    clusterId: string;
    notificationMode: AlertNotificationMode;
    title: string;
    summary: string;
    publishedAt: Date;
    timePrecision: 'instant' | 'day';
    itemIngestedAt: Date | null;
    sourceDisplayName: string;
    socialMeta: Partial<FeedItemSocialMeta> | null | undefined;
    socialSourceMissingMeta: boolean;
    itemVec: number[] | null;
    monitorVecById: Map<string, number[]>;
    sharedMeta: {
      feedItemId: string;
      sourceId: string;
      clusterId: string | null;
      itemTitle: string;
      itemPublishedAt: Date;
      sourceDisplayName: string;
    };
    extraEvidenceItemIds?: string[];
    extraClusterIds?: string[];
  }): Promise<{ matched: number; alertsCreated: number; dropped: number }> {
    const m = params.candidate.monitor;
    const monitorId = String(m._id);
    const userId = String(m.userId);
    const effectiveNotificationMode = resolveEffectiveAlertNotificationMode({
      requestedMode: params.notificationMode,
      itemIngestedAt: params.itemIngestedAt,
      monitorCreatedAt: (m as { createdAt?: Date | string }).createdAt,
      itemPublishedAt: params.publishedAt,
      itemTimePrecision: params.timePrecision,
      baselineStatus: (m as { baselineStatus?: string }).baselineStatus,
    });
    if (effectiveNotificationMode !== params.notificationMode) {
      this.logger.debug(
        `event=alert_notify_mode_downgrade monitorId=${monitorId} feedItemId=${params.feedItemId} from=${params.notificationMode} to=${effectiveNotificationMode}`,
      );
    }
    const evidenceAlreadyBound = await this.developments.hasEvidenceItem(
      monitorId,
      params.feedItemId,
    );
    const historySkip = resolveCreationHistoryIntelSkip({
      requestedMode: params.notificationMode,
      effectiveMode: effectiveNotificationMode,
      baselineStatus: (m as { baselineStatus?: string }).baselineStatus,
      historySeededAt: (m as { historySeededAt?: Date | string | null }).historySeededAt,
      itemIngestedAt: params.itemIngestedAt,
      evidenceAlreadyBound,
    });
    if (historySkip.skip) {
      this.logger.debug(
        `event=alert_eval_skip monitorId=${monitorId} feedItemId=${params.feedItemId} reason=${historySkip.reason} mode=${effectiveNotificationMode}`,
      );
      return { matched: 0, alertsCreated: 0, dropped: 0 };
    }
    const baseMeta = {
      ...params.sharedMeta,
      notificationMode: effectiveNotificationMode,
      recallOrigins: params.candidate.origins,
    };
    if (
      await this.decisions.exists(
        monitorId,
        params.feedItemId,
        effectiveNotificationMode,
      )
    ) {
      this.logger.debug(
        `event=alert_eval_skip monitorId=${monitorId} feedItemId=${params.feedItemId} reason=decision_exists mode=${effectiveNotificationMode}`,
      );
      return { matched: 0, alertsCreated: 0, dropped: 0 };
    }
    const judge = normalizeMonitorJudge(m.judge);

    const monitorSourceIds = (m.sourceIds ?? []).map((x) => String(x));
    const stages: GateDecisionStageInput[] = [];
    const coreTerms = resolveAdmissionTerms({
      entities: m.entities,
      keywords: m.keywords,
    });

    const monitorVec = params.monitorVecById.get(monitorId) ?? null;
    const admission = decideAdmission({
      bindings: m.sourceBindings,
      sourceIds: monitorSourceIds,
      sourceId: params.sourceId,
      minCosine: m.minCosine,
      judge,
      itemVec: params.itemVec,
      monitorVec,
      socialMeta: params.socialMeta,
      socialSourceMissingMeta: params.socialSourceMissingMeta,
      title: params.title,
      summary: params.summary,
      entities: coreTerms.entities,
      keywords: coreTerms.keywords,
    });

    if (!admission.admitted) {
      await this.decisions.record({
        ...baseMeta,
        monitorId,
        userId,
        finalAction: 'drop',
        stages: [
          {
            stage: GATE_STAGE_ADMISSION,
            action: 'drop',
            reasonCode: 'reason' in admission ? admission.reason : 'admission_miss',
            reasonText: '',
            score: null,
          },
        ],
        sourceRole: admission.sourceRole,
        llm: null,
        admissionOutcome: 'missed',
      });
      this.logger.debug(
        `event=admission_miss monitorId=${monitorId} feedItemId=${params.feedItemId} reason=${'reason' in admission ? admission.reason : 'miss'}`,
      );
      return { matched: 0, alertsCreated: 0, dropped: 1 };
    }

    stages.push({
      stage: GATE_STAGE_ADMISSION,
      action: 'admit',
      reasonCode: admission.reasons.join('+'),
      reasonText: '',
      score: admission.semanticScore,
    });

    const outcome = await this.evaluateAuthorPath({
      monitor: m,
      monitorId,
      userId,
      feedItemId: params.feedItemId,
      sourceId: params.sourceId,
      clusterId: params.clusterId || null,
      title: params.title,
      summary: params.summary,
      publishedAt: params.publishedAt,
      timePrecision: params.timePrecision,
      itemIngestedAt: params.itemIngestedAt,
      sourceDisplayName: params.sourceDisplayName,
      socialMeta: params.socialMeta,
      itemVec: params.itemVec,
      admission,
      judge,
      stages,
      baseMeta,
      candidateOrigins: params.candidate.origins,
      effectiveNotificationMode,
      extraEvidenceItemIds: params.extraEvidenceItemIds,
      extraClusterIds: params.extraClusterIds,
    });
    return {
      matched: 1,
      alertsCreated: outcome.alertsCreated,
      dropped: outcome.dropped,
    };
  }

  private async evaluateAuthorPath(params: {
    monitor: {
      title?: string;
      topicPrompt?: string;
      topicScope?: unknown;
      keywords?: string[];
      entities?: unknown;
      monitorType?: string;
      minCosine?: number;
      criteriaPromptDefault?: string;
      isOfficial?: boolean;
      titleI18n?: unknown;
      createdAt?: Date | string;
    };
    monitorId: string;
    userId: string;
    feedItemId: string;
    sourceId: string;
    clusterId: string | null;
    title: string;
    summary: string;
    publishedAt: Date;
    timePrecision: 'instant' | 'day';
    itemIngestedAt: Date | null;
    sourceDisplayName: string;
    socialMeta: Partial<FeedItemSocialMeta> | null | undefined;
    itemVec?: number[] | null;
    admission: {
      sourceRole: string;
      quote: string;
      reasons: string[];
      semanticScore: number | null;
    };
    judge: ReturnType<typeof normalizeMonitorJudge>;
    stages: GateDecisionStageInput[];
    baseMeta: {
      feedItemId: string;
      sourceId: string;
      clusterId: string | null;
      itemTitle: string;
      itemPublishedAt: Date;
      sourceDisplayName: string;
      notificationMode: AlertNotificationMode;
      recallOrigins?: string[];
    };
    candidateOrigins?: string[];
    effectiveNotificationMode: AlertNotificationMode;
    extraEvidenceItemIds?: string[];
    extraClusterIds?: string[];
  }): Promise<{ dropped: number; alertsCreated: number }> {
    const skipAuthor = resolveAuthorDevelopmentSkipReason(params.socialMeta);
    if (skipAuthor) {
      params.stages.push({
        stage: GATE_STAGE_LLM,
        action: 'drop',
        reasonCode: skipAuthor,
        reasonText: '',
      });
      await this.decisions.record({
        ...params.baseMeta,
        monitorId: params.monitorId,
        userId: params.userId,
        finalAction: 'drop',
        stages: params.stages,
        sourceRole: params.admission.sourceRole,
        llm: null,
        admissionOutcome: 'admitted',
      });
      this.logger.debug(
        `event=author_development_skip monitorId=${params.monitorId} feedItemId=${params.feedItemId} reason=${skipAuthor}`,
      );
      return { dropped: 1, alertsCreated: 0 };
    }

    const m = params.monitor;
    const mergeScopeKey =
      params.clusterId && Types.ObjectId.isValid(params.clusterId)
        ? params.clusterId
        : params.feedItemId;
    const sameCluster = await this.developments.findMergeCandidate(
      params.monitorId,
      mergeScopeKey,
    );
    const listed = await this.developments.listForEditorCatalog(
      params.monitorId,
      COLD_START.developmentCatalogCap,
    );
    const pack = buildEditorEvidencePack({
      listed,
      sameCluster,
      catalogCap: COLD_START.developmentCatalogCap,
      focusRecent: COLD_START.developmentFocusRecent,
      blurbMax: COLD_START.developmentCatalogBlurbMax,
    });
    const attachTargets = pack.catalog
      .map((card) => pack.rowsById.get(card.id))
      .filter((row): row is NonNullable<typeof row> => Boolean(row?.id && row.mergeScopeKey))
      .map((row) => ({
        id: row.id,
        mergeScopeKey: row.mergeScopeKey,
        title: row.title,
        summary: row.summary,
        timelineAt: row.timelineAt,
      }));

    let decidedAttachId: string | null = null;
    let attachSource: AuthorAttachSource = 'none';
    let attachFallbackReason = '';

    const probeAtMs = (() => {
      const raw = params.publishedAt;
      if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw.getTime();
      const parsed = Date.parse(String(raw ?? ''));
      return Number.isFinite(parsed) ? parsed : NaN;
    })();
    const sameClaimOpts = {
      minSharedTokens: COLD_START.sameClaimMinSharedTokens,
      minTitleJaccard: COLD_START.sameClaimMinTitleJaccard,
      minCoverage: COLD_START.sameClaimMinCoverage,
      excludeTerms: Array.isArray(m.entities) ? (m.entities as string[]) : [],
      windowHours: COLD_START.sameClaimWindowHours,
      probeAtMs,
    };
    const catalogForClaim = attachTargets.map((row) => ({
      id: row.id,
      title: row.title,
      summary: row.summary,
      timelineAtMs: Date.parse(String(row.timelineAt ?? '')) || 0,
    }));

    if (sameCluster) {
      decidedAttachId = sameCluster.id;
      attachSource = 'hard';
      this.logger.debug(
        `event=attach_development_skip monitorId=${params.monitorId} feedItemId=${params.feedItemId} source=hard attach=${decidedAttachId}`,
      );
    } else {
      const nearDup = findSameClaimAttachTarget(params.title, catalogForClaim, sameClaimOpts);
      if (nearDup) {
        decidedAttachId = nearDup.id;
        attachSource = 'near_dup';
        this.logger.debug(
          `event=attach_development_near_dup monitorId=${params.monitorId} feedItemId=${params.feedItemId} attach=${decidedAttachId} jaccard=${nearDup.jaccard.toFixed(3)} shared=${nearDup.shared}`,
        );
      } else if (pack.catalog.length) {
        const chosen = await this.authorDevelopment.chooseAttach({
          monitorId: params.monitorId,
          userId: params.userId,
          feedItemId: params.feedItemId,
          monitorTitle: String(m.title ?? ''),
          topicPrompt: String(m.topicPrompt ?? ''),
          topicScope: normalizeTopicScope(m.topicScope),
          title: params.title,
          summary: params.summary,
          quote: params.admission.quote,
          judge: params.judge,
          promptDefault: String(m.criteriaPromptDefault ?? ''),
          catalog: pack.catalog,
          focus: pack.focus,
        });
        if (!chosen.ok) {
          attachFallbackReason = chosen.reason;
          decidedAttachId = null;
          attachSource = 'none';
          this.logger.warn(
            `event=attach_invalid_fallback_create monitorId=${params.monitorId} feedItemId=${params.feedItemId} reason=${chosen.reason} callLogId=${chosen.callLogId}`,
          );
        } else {
          decidedAttachId = chosen.attachDevelopmentId;
          attachSource = decidedAttachId ? 'llm' : 'none';
          this.logger.debug(
            `event=attach_development_chosen monitorId=${params.monitorId} feedItemId=${params.feedItemId} attach=${decidedAttachId ?? ''} source=llm callLogId=${chosen.callLogId}`,
          );
        }
      }
    }

    // Vector attach shadow: log only; do not change decidedAttachId
    await this.logAttachVectorShadow({
      monitorId: params.monitorId,
      feedItemId: params.feedItemId,
      itemVec: params.itemVec ?? null,
      itemPublishedAt: params.publishedAt,
      listed,
      decidedAttachId,
      attachSource,
    });

    let existingAttached: { title: string; summary: string } | null = null;
    if (decidedAttachId) {
      const fromPack = pack.rowsById.get(decidedAttachId);
      const packedTitle = String(fromPack?.title ?? '').trim();
      const packedSummary = String(fromPack?.summary ?? '').trim();
      if (packedTitle && packedSummary) {
        existingAttached = { title: packedTitle, summary: packedSummary };
      } else {
        const fetched = await this.developments.getOne(params.monitorId, decidedAttachId);
        const title = String(fetched?.title ?? '').trim();
        const summary = String(fetched?.summary ?? '').trim();
        if (title && summary) {
          existingAttached = { title, summary };
        }
      }
    }

    let cardEvidence: CardEvidenceBrief[] = [];
    if (decidedAttachId) {
      try {
        cardEvidence = await this.loadAttachedCardEvidence({
          monitorId: params.monitorId,
          decidedAttachId,
          listed,
          sameCluster,
          excludeFeedItemId: params.feedItemId,
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        this.logger.warn(
          `event=card_evidence_load_fail monitorId=${params.monitorId} developmentId=${decidedAttachId} err=${msg}`,
        );
      }
    }

    let authoredFromDelta: AuthorDevelopmentResult | null = null;
    let deltaDecidedUpsertText = false;
    let deltaReasonPrefix = '';
    let deltaDetachHandoff: {
      reason: string;
      detachedFrom: { title: string; summary: string } | null;
    } | null = null;

    if (decidedAttachId && existingAttached) {
      const delta = await this.authorDevelopment.judgeDelta({
        monitorId: params.monitorId,
        userId: params.userId,
        feedItemId: params.feedItemId,
        existing: existingAttached,
        cardEvidence,
        title: params.title,
        summary: params.summary,
        quote: params.admission.quote,
        judge: params.judge,
        promptDefault: String(m.criteriaPromptDefault ?? ''),
      });
      this.logger.debug(
        `event=development_delta monitorId=${params.monitorId} feedItemId=${params.feedItemId} attach=${decidedAttachId} mergeMode=${delta.mergeMode} hasNewVerifiableFact=${delta.hasNewVerifiableFact} failed=${delta.failed} callLogId=${delta.callLogId}`,
      );

      if (delta.failed) {
        params.stages.push({
          stage: GATE_STAGE_LLM,
          action: 'drop',
          reasonCode: 'llm_failed',
          reasonText: attachFallbackReason
            ? `${delta.reason} [attach_invalid_fallback_create:${attachFallbackReason}]`
            : delta.reason,
        });
        await this.decisions.record({
          ...params.baseMeta,
          monitorId: params.monitorId,
          userId: params.userId,
          finalAction: 'drop',
          stages: params.stages,
          sourceRole: params.admission.sourceRole,
          llm: {
            action: 'drop',
            reason: delta.reason,
            promptHash: delta.promptHash,
            callLogId: delta.callLogId,
            latencyMs: delta.latencyMs,
            failed: delta.failed,
            inScope: null,
            scopeForced: false,
            isStateChange: null,
            stateChangeForced: false,
          },
          admissionOutcome: 'admitted',
        });
        return { dropped: 1, alertsCreated: 0 };
      }

      if (delta.mergeMode === 'drop' && delta.hasNewVerifiableFact === true) {
        const detachedFrom = decidedAttachId;
        // Keep the old card claim before detach for Author create anti-rewrite
        deltaDetachHandoff = {
          reason: delta.reason,
          detachedFrom: {
            title: existingAttached.title,
            summary: existingAttached.summary,
          },
        };
        params.stages.push({
          stage: GATE_STAGE_LLM,
          action: 'drop',
          reasonCode: 'delta_detach_then_create',
          reasonText: attachFallbackReason
            ? `${delta.reason} [delta_detach:${detachedFrom}] [attach_invalid_fallback_create:${attachFallbackReason}]`
            : `${delta.reason} [delta_detach:${detachedFrom}]`,
        });
        this.logger.debug(
          `event=development_delta_detach monitorId=${params.monitorId} feedItemId=${params.feedItemId} detachedFrom=${detachedFrom} callLogId=${delta.callLogId}`,
        );
        decidedAttachId = null;
        existingAttached = null;
        cardEvidence = [];
        attachSource = 'delta_detach';
        deltaReasonPrefix = '[delta_detach_then_create] ';
      } else if (delta.mergeMode === 'drop') {
        params.stages.push({
          stage: GATE_STAGE_LLM,
          action: 'drop',
          reasonCode: 'delta_drop',
          reasonText: attachFallbackReason
            ? `${delta.reason} [attach_invalid_fallback_create:${attachFallbackReason}]`
            : delta.reason,
        });
        await this.decisions.record({
          ...params.baseMeta,
          monitorId: params.monitorId,
          userId: params.userId,
          finalAction: 'drop',
          stages: params.stages,
          sourceRole: params.admission.sourceRole,
          llm: {
            action: 'drop',
            reason: delta.reason,
            promptHash: delta.promptHash,
            callLogId: delta.callLogId,
            latencyMs: delta.latencyMs,
            failed: false,
            inScope: null,
            scopeForced: false,
            isStateChange: null,
            stateChangeForced: false,
          },
          admissionOutcome: 'admitted',
        });
        return { dropped: 1, alertsCreated: 0 };
      } else if (delta.mergeMode === 'evidence_only') {
        // criteria already in delta input; evidence_only = confirm attach evidence and wake, short-circuit skip author
        authoredFromDelta = {
          action: 'wake',
          importance: 'medium',
          title: existingAttached.title,
          summary: existingAttached.summary,
          whyItMatters: '',
          watchNext: '',
          structuredFact: null,
          mergeMode: 'evidence_only',
          attachDevelopmentId: decidedAttachId,
          reason: delta.reason,
          promptHash: delta.promptHash,
          callLogId: delta.callLogId,
          latencyMs: delta.latencyMs,
          failed: false,
          metrics: [],
        };
      } else {
        deltaDecidedUpsertText = true;
        deltaReasonPrefix = '[delta:upsert_text] ';
      }
    }

    // Draft language follows the monitor owner (personal = creator; official = official account); subscriber read path / fanout translated separately
    const ownerLocale = await this.userPreferences.getLocaleOrDefault(params.userId);
    const authored =
      authoredFromDelta ??
      (await this.authorDevelopment.author({
        monitorId: params.monitorId,
        userId: params.userId,
        feedItemId: params.feedItemId,
        monitorTitle: String(m.title ?? ''),
        topicPrompt: String(m.topicPrompt ?? ''),
        topicScope: normalizeTopicScope(m.topicScope),
        sourceRole: params.admission.sourceRole,
        sourceDisplayName: params.sourceDisplayName,
        title: params.title,
        summary: params.summary,
        quote: params.admission.quote,
        judge: params.judge,
        promptDefault: String(m.criteriaPromptDefault ?? ''),
        admissionReasons: params.admission.reasons as never,
        semanticScore: params.admission.semanticScore,
        monitorType: String(m.monitorType ?? '') || null,
        decidedAttachDevelopmentId: decidedAttachId,
        catalog: pack.catalog,
        focus: pack.focus,
        existingAttached,
        cardEvidence,
        deltaDecidedUpsertText,
        deltaDetachHandoff,
        locale: ownerLocale,
      }));

    params.stages.push({
      stage: GATE_STAGE_LLM,
      action: authored.action,
      reasonCode: authored.failed
        ? 'llm_failed'
        : authoredFromDelta
          ? 'delta_evidence_only'
          : `author_${authored.action}`,
      reasonText: attachFallbackReason
        ? `${deltaReasonPrefix}${authored.reason} [attach_invalid_fallback_create:${attachFallbackReason}]`
        : `${deltaReasonPrefix}${authored.reason}`,
    });

    const llmMeta = {
      action: authored.action,
      reason: authored.reason,
      promptHash: authored.promptHash,
      callLogId: authored.callLogId,
      latencyMs: authored.latencyMs,
      failed: authored.failed,
      inScope: null as boolean | null,
      scopeForced: false,
      isStateChange: authored.action === 'wake' ? true : null,
      stateChangeForced: false,
    };

    if (authored.action === 'drop') {
      await this.decisions.record({
        ...params.baseMeta,
        monitorId: params.monitorId,
        userId: params.userId,
        finalAction: 'drop',
        stages: params.stages,
        sourceRole: params.admission.sourceRole,
        llm: llmMeta,
        admissionOutcome: 'admitted',
      });
      return { dropped: 1, alertsCreated: 0 };
    }

    // After create draft: if the claim matches a catalog card phase, force attach the old card (prevent background promotion to a new card)
    let wakeTitle = authored.title;
    let wakeSummary = authored.summary;
    let wakeWhy = authored.whyItMatters;
    let wakeWatch = authored.watchNext;
    let wakeFact = authored.structuredFact;
    let forcedEvidenceOnly = false;
    if (!decidedAttachId && catalogForClaim.length) {
      const postHit = findSameClaimAttachTarget(authored.title, catalogForClaim, sameClaimOpts);
      if (postHit) {
        decidedAttachId = postHit.id;
        attachSource = 'same_claim_post';
        forcedEvidenceOnly = true;
        const hitRow = pack.rowsById.get(postHit.id);
        const hitTitle = String(hitRow?.title ?? '').trim();
        const hitSummary = String(hitRow?.summary ?? '').trim();
        if (hitTitle && hitSummary) {
          wakeTitle = hitTitle;
          wakeSummary = hitSummary;
          wakeWhy = '';
          wakeWatch = '';
          wakeFact = null;
        }
        this.logger.debug(
          `event=attach_same_claim_post monitorId=${params.monitorId} feedItemId=${params.feedItemId} attach=${decidedAttachId} jaccard=${postHit.jaccard.toFixed(3)}`,
        );
      }
    }

    const evidenceItemIds = uniqValidObjectIds([
      params.feedItemId,
      ...(params.extraEvidenceItemIds ?? []),
    ]);
    const clusterIds = uniqValidObjectIds([
      params.clusterId,
      ...(params.extraClusterIds ?? []),
    ]);

    const severity = mapAuthorImportanceToSeverity(authored.importance);
    const attach = resolveAuthorAttachTarget(
      decidedAttachId,
      attachTargets,
      mergeScopeKey,
    );
    const mergeMode = resolveAuthoredMergeMode(
      attach.attached,
      forcedEvidenceOnly
        ? 'evidence_only'
        : deltaDecidedUpsertText
          ? 'upsert_text'
          : authored.mergeMode,
    );
    if (attach.attached) {
      this.logger.debug(
        `event=alert_attach_development monitorId=${params.monitorId} feedItemId=${params.feedItemId} developmentId=${decidedAttachId} mergeMode=${mergeMode} mergeScopeKey=${attach.mergeScopeKey} source=${attachSource}`,
      );
    } else if (attachSource !== 'none') {
      this.logger.debug(
        `event=alert_attach_override_miss monitorId=${params.monitorId} feedItemId=${params.feedItemId} source=${attachSource}`,
      );
    }

    const quality = computeDevelopmentQualityScores({
      attached: attach.attached,
      mergeMode,
      importance: authored.importance,
      evidenceCount: evidenceItemIds.length + (attach.attached ? 1 : 0),
      sourceRole: params.admission.sourceRole,
    });

    const upserted = await this.developments.upsertAuthoredByScope({
      monitorId: params.monitorId,
      userId: params.userId,
      title: wakeTitle,
      summary: wakeSummary,
      rationale: authored.reason,
      whyItMatters: wakeWhy,
      watchNext: wakeWatch,
      structuredFact: wakeFact,
      severity,
      noveltyScore: quality.noveltyScore,
      confidence: quality.confidence,
      evidenceItemIds,
      clusterIds,
      primaryEvidenceItemId: params.feedItemId,
      mergeScopeKey: attach.mergeScopeKey,
      occurredAt: params.publishedAt,
      timelineAt: params.publishedAt,
      timePrecision: params.timePrecision,
      locale: ownerLocale,
      mergeMode,
    });

    if (this.scheduler) {
      const delayMs =
        params.effectiveNotificationMode === 'historical_backfill' ? 60_000 : 0;
      for (const id of evidenceItemIds) {
        this.scheduler.enqueueExtractEvidenceImage(id, { delayMs }).catch((e) => {
          const msg = e instanceof Error ? e.message : String(e);
          this.logger.debug(`event=extract_image_enqueue_fail feedItemId=${id} err=${msg.slice(0, 120)}`);
        });
      }
    }

    const isOfficial = Boolean(m.isOfficial);
    if (isOfficial && (upserted.created || upserted.textChanged)) {
      this.localizeJob
        .enqueueForDevelopment({
          monitorId: params.monitorId,
          developmentId: upserted.development.id,
          title: upserted.development.title,
          summary: upserted.development.summary,
        })
        .catch((e) => {
          const msg = e instanceof Error ? e.message : String(e);
          this.logger.warn(
            `event=localize_enqueue_fail monitorId=${params.monitorId} developmentId=${upserted.development.id} err=${msg}`,
          );
        });
    }

    const reasonCode: AlertReasonCode = authored.failed ? 'keyword_hit' : 'llm_wake';
    const urgency = computeUrgencyScore({
      semanticScore: params.admission.semanticScore,
      minCosine: normalizeMinCosine(m.minCosine),
      sourceRole: params.admission.sourceRole,
      admissionReasons: params.admission.reasons as never,
      importance: authored.importance,
      mergeMode,
      llmFailed: authored.failed,
      notificationMode: params.effectiveNotificationMode,
      created: upserted.created,
      textChanged: upserted.textChanged,
    });

    const wakePlan = resolveWakeNotifyPlan({
      created: upserted.created,
      textChanged: upserted.textChanged,
      notifyPolicy: String((m as { notifyPolicy?: unknown }).notifyPolicy ?? 'important'),
      severity: upserted.development.severity,
    });
    const notifyPlan = {
      ...wakePlan,
      enqueueEmail:
        wakePlan.createInbox &&
        isEmailOnDevelopmentUpdateEnabled(
          (m as { emailOnDevelopmentUpdate?: unknown }).emailOnDevelopmentUpdate,
        ),
    };

    if (isOfficial) {
      const fanout = await this.alertFanout.fanoutWake({
        monitorId: params.monitorId,
        ownerUserId: params.userId,
        monitorTitle: String(m.title ?? ''),
        titleI18n: m.titleI18n,
        feedItemId: params.feedItemId,
        sourceId: params.sourceId,
        clusterId: params.clusterId,
        quote: params.admission.quote,
        developmentId: upserted.development.id,
        developmentTitle: upserted.development.title,
        developmentSummary: upserted.development.summary,
        authorScreenName: String(params.socialMeta?.authorScreenName ?? ''),
        sourceDisplayName: params.sourceDisplayName,
        itemTitle: params.title,
        itemPublishedAt: params.publishedAt,
        itemIngestedAt: params.itemIngestedAt,
        requestedNotificationMode: params.effectiveNotificationMode,
        reasonCode,
        sourceRole: params.admission.sourceRole,
        stages: params.stages,
        llm: llmMeta,
        urgency,
        recallOrigins: params.candidateOrigins,
          admissionOutcome: 'admitted',
          fanoutSubscribers: params.effectiveNotificationMode === 'realtime',
          created: upserted.created,
          textChanged: upserted.textChanged,
        });
        return { dropped: 0, alertsCreated: fanout.alertsCreated };
      }

    const created = await this.emitWakeAuthored({
      ...params.baseMeta,
      monitorId: params.monitorId,
      userId: params.userId,
      monitorTitle: String(m.title ?? ''),
      quote: params.admission.quote,
      developmentId: upserted.development.id,
      developmentTitle: upserted.development.title,
      developmentSummary: upserted.development.summary,
      authorScreenName: String(params.socialMeta?.authorScreenName ?? ''),
      reasonCode,
      sourceRole: params.admission.sourceRole,
      stages: params.stages,
      llm: llmMeta,
      urgency,
      notifyPlan,
    });
    return { dropped: 0, alertsCreated: created ? 1 : 0 };
  }

  private async emitWakeAuthored(params: {
    monitorId: string;
    userId: string;
    feedItemId: string;
    sourceId: string;
    clusterId: string | null;
    notificationMode: AlertNotificationMode;
    itemTitle: string;
    itemPublishedAt: Date;
    sourceDisplayName: string;
    monitorTitle: string;
    quote: string;
    developmentId?: string | null;
    developmentTitle?: string;
    developmentSummary?: string;
    authorScreenName: string;
    reasonCode: AlertReasonCode;
    sourceRole: string;
    stages: GateDecisionStageInput[];
    llm: Parameters<GateDecisionService['record']>[0]['llm'];
    urgency: UrgencyScoreResult;
    recallOrigins?: string[];
    notifyPlan: {
      createInbox: boolean;
      enqueuePush: boolean;
      enqueueEmail?: boolean;
      developmentEvent: 'created' | 'updated' | null;
    };
  }): Promise<boolean> {
    const decisionId = await this.decisions.record({
      monitorId: params.monitorId,
      userId: params.userId,
      feedItemId: params.feedItemId,
      sourceId: params.sourceId,
      clusterId: params.clusterId,
      finalAction: 'wake',
      stages: params.stages,
      sourceRole: params.sourceRole,
      llm: params.llm,
      notificationMode: params.notificationMode,
      itemTitle: params.itemTitle,
      itemPublishedAt: params.itemPublishedAt,
      sourceDisplayName: params.sourceDisplayName,
      recallOrigins: params.recallOrigins,
      admissionOutcome: 'admitted',
    });

    const dedupeCluster =
      params.clusterId && Types.ObjectId.isValid(params.clusterId)
        ? params.clusterId
        : params.feedItemId;
    const dedupeKey = `${params.monitorId}:${params.userId}:${dedupeCluster}`;
    const { alert, created } = await this.alerts.createOrGet({
      monitorId: params.monitorId,
      userId: params.userId,
      feedItemId: params.feedItemId,
      sourceId: params.sourceId,
      clusterId: params.clusterId,
      quote: params.quote,
      developmentId: params.developmentId ?? null,
      developmentTitle: params.developmentTitle ?? '',
      developmentSummary: params.developmentSummary ?? '',
      sourceDisplayName: params.sourceDisplayName,
      authorScreenName: params.authorScreenName,
      reasonCode: params.reasonCode,
      dedupeKey,
      notificationMode: params.notificationMode,
      publishedAt: params.itemPublishedAt,
      suppressReason: '',
      decisionId: decisionId || null,
      urgency: params.urgency,
    });

    if (decisionId) {
      await this.decisions.attachAlertId(decisionId, String(alert._id));
    }
    if (params.developmentId) {
      await this.developments.attachAlertId(params.developmentId, String(alert._id));
    }

    const nextTitle = String(params.developmentTitle ?? '').trim().slice(0, 300);
    const nextSummary = String(params.developmentSummary ?? '').trim().slice(0, 2000);
    if (nextTitle || nextSummary) {
      alert.developmentTitle = nextTitle;
      alert.developmentSummary = nextSummary;
      if (!created) {
        await alert.updateOne({
          $set: { developmentTitle: nextTitle, developmentSummary: nextSummary },
        });
      }
    }

    if (params.notifyPlan.createInbox) {
      try {
        await this.alertNotify.notifyFromAlert({
          alert,
          monitorTitle: params.monitorTitle,
          enqueuePush: params.notifyPlan.enqueuePush,
          enqueueEmail: params.notifyPlan.enqueueEmail === true,
          developmentEvent: params.notifyPlan.developmentEvent ?? 'created',
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        this.logger.warn(
          `event=author_wake_notify_fail monitorId=${params.monitorId} alertId=${String(alert._id)} err=${msg}`,
        );
      }
    }

    return created;
  }

  /**
   * Vector attach shadow: compare this item with catalog primary evidence cosine; log prefer / gray / none.
   * Does not modify decidedAttachId; failures are silently skipped.
   */
  private async logAttachVectorShadow(params: {
    monitorId: string;
    feedItemId: string;
    itemVec: number[] | null;
    itemPublishedAt: Date;
    listed: Array<{
      id: string;
      primaryEvidenceItemId?: string | null;
      timelineAt?: string;
    }>;
    decidedAttachId: string | null;
    attachSource: AuthorAttachSource;
  }): Promise<void> {
    try {
      if (!params.itemVec?.length || !params.listed.length) return;
      const itemPublishedAtMs = params.itemPublishedAt.getTime();
      if (!Number.isFinite(itemPublishedAtMs)) return;

      const candidates = params.listed.map((row) => ({
        id: row.id,
        primaryEvidenceItemId: row.primaryEvidenceItemId
          ? String(row.primaryEvidenceItemId)
          : null,
        timelineAtMs: Date.parse(String(row.timelineAt ?? '')),
      }));
      const evidenceIds = candidates
        .map((c) => c.primaryEvidenceItemId)
        .filter((id): id is string => Boolean(id))
        .slice(0, ATTACH_VECTOR_SHADOW.candidateCap);
      if (!evidenceIds.length) return;

      const vectorsByFeedItemId = await this.vectorStore.getFeedItemVectors(evidenceIds);
      const hit = pickAttachVectorShadowHit({
        itemVec: params.itemVec,
        itemPublishedAtMs,
        candidates,
        vectorsByFeedItemId,
      });
      if (hit.scored <= 0) return;

      const matchesDecided =
        Boolean(params.decidedAttachId) &&
        params.decidedAttachId === hit.bestDevelopmentId;
      this.logger.log(
        `event=attach_vector_shadow monitorId=${params.monitorId} feedItemId=${params.feedItemId} band=${hit.band} bestCos=${hit.bestCosine ?? ''} bestDev=${hit.bestDevelopmentId ?? ''} decidedAttach=${params.decidedAttachId ?? ''} attachSource=${params.attachSource} matchDecided=${matchesDecided} inWindow=${hit.inWindow} scored=${hit.scored} preferMin=${ATTACH_VECTOR_SHADOW.preferMinCosine} grayMin=${ATTACH_VECTOR_SHADOW.grayMinCosine} windowHours=${ATTACH_VECTOR_SHADOW.windowHours}`,
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.debug(
        `event=attach_vector_shadow_skip monitorId=${params.monitorId} feedItemId=${params.feedItemId} err=${msg.slice(0, 160)}`,
      );
    }
  }

  private async loadAttachedCardEvidence(params: {
    monitorId: string;
    decidedAttachId: string;
    listed: Array<{
      id: string;
      evidenceItemIds?: string[];
      primaryEvidenceItemId?: string | null;
    }>;
    sameCluster: {
      id: string;
      evidenceItemIds?: string[];
      primaryEvidenceItemId?: string | null;
    } | null;
    excludeFeedItemId: string;
  }): Promise<CardEvidenceBrief[]> {
    let attached =
      params.sameCluster?.id === params.decidedAttachId ? params.sameCluster : null;
    if (!attached) {
      attached = params.listed.find((row) => row.id === params.decidedAttachId) ?? null;
    }
    if (!attached) {
      attached = await this.developments.getOne(params.monitorId, params.decidedAttachId);
    }
    if (!attached) return [];

    const evidenceItemIds = uniqValidObjectIds(attached.evidenceItemIds ?? []);
    const neededIds = evidenceItemIds.filter((id) => id !== params.excludeFeedItemId);
    if (neededIds.length === 0) return [];

    const itemOids = neededIds.map((id) => new Types.ObjectId(id));
    const itemRows = await this.feedItemModel
      .find({ _id: { $in: itemOids } })
      .select({ title: 1, summary: 1, publishedAt: 1, sourceId: 1 })
      .lean()
      .exec();
    const sourceIds = uniqValidObjectIds(
      itemRows.map((row) => {
        const raw = row.sourceId as unknown;
        if (raw && typeof raw === 'object' && '_id' in (raw as object)) {
          return String((raw as { _id: unknown })._id);
        }
        return String(raw ?? '');
      }),
    );
    const sourceNameById = new Map<string, string>();
    if (sourceIds.length > 0) {
      const sources = await this.sourceModel
        .find({ _id: { $in: sourceIds.map((id) => new Types.ObjectId(id)) } })
        .select({ displayName: 1 })
        .lean()
        .exec();
      for (const source of sources) {
        sourceNameById.set(String(source._id), String(source.displayName ?? '').trim());
      }
    }

    return selectCardEvidenceBriefs({
      evidenceItemIds,
      primaryEvidenceItemId: attached.primaryEvidenceItemId,
      excludeFeedItemId: params.excludeFeedItemId,
      items: itemRows.map((row) => {
        const sourceId = String(
          row.sourceId && typeof row.sourceId === 'object' && '_id' in (row.sourceId as object)
            ? (row.sourceId as { _id: unknown })._id
            : (row.sourceId ?? ''),
        );
        return {
          id: String(row._id),
          sourceId,
          title: String(row.title ?? ''),
          summary: String(row.summary ?? ''),
          publishedAt: row.publishedAt as Date,
          sourceDisplayName: sourceNameById.get(sourceId) ?? '',
        };
      }),
    });
  }
}

function mapAuthorImportanceToSeverity(
  importance: 'critical' | 'high' | 'medium',
): DevelopmentSeverity {
  if (importance === 'critical') return 'critical';
  if (importance === 'high') return 'high';
  return 'medium';
}
