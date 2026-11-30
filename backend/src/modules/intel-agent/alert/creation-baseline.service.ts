import { Injectable, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { FeedItem, FeedItemDocument } from '../../feed-items/schemas/feed-item.schema';
import type { FeedItemSocialMeta } from '../../feed-items/feed-social-classification.util';
import { buildFeedItemEmbeddingText } from '../../feed-items/feed-embedding-text.util';
import { EMBEDDING_TEXT_TYPE } from '../../feed-items/feed-embedding.types';
import { FeedSimEmbeddingService } from '../../feed-items/feed-sim-embedding.service';
import { FeedIncrementalClusterService } from '../../feed-items/feed-incremental-cluster.service';
import { Monitor, MonitorDocument } from '../../monitors/schemas/monitor.schema';
import {
  primarySubjectFeedBindings,
  type MonitorFeedStrictness,
} from '../../monitors/monitor-source-role';
import { resolveAdmissionTerms } from '../../monitors/monitor-semantic.util';
import { resolveEffectiveCriteriaPrompt } from '../../monitors/monitor-judge.util';
import { Source, SourceDocument } from '../../sources/schemas/source.schema';
import { VectorStoreService } from '../../vector-store/vector-store.service';
import type { FeedItemPayload } from '../../vector-store/vector-store.types';
import { LlmRouterService } from '../../llm/llm-router.service';
import { UserPreferencesService } from '../../users/user-preferences.service';
import { LoggerService } from '../../logger';
import { DevelopmentsService } from '../developments/developments.service';
import {
  decideAdmission,
  ENTITY_HIT_MIN_SEMANTIC,
  textHardHitsCoreEntities,
} from './admission.util';
import {
  BASELINE_ADMIT_CAP,
  BASELINE_WINDOW_MS,
  PRIMARY_LIMIT_PER_SOURCE,
  buildBaselineCatchupSystemPrompt,
  buildBaselineCatchupUserPrompt,
  buildBaselineGroupSystemPrompt,
  buildBaselineGroupUserPrompt,
  formatBaselineCatalogLine,
  normalizeBaselineCatchupOutput,
  normalizeBaselineGroups,
  primaryBaselineFeedEligibleFilter,
  resolveBaselineIntentSummary,
  resolveBaselineOccurredAt,
  resolveBaselinePersistLocale,
  selectNewestBaselineGroups,
} from './creation-baseline.util';

export type CreationBaselineBuildOpts = {
  /** User language; title/summary are drafted and persisted in this language */
  locale?: string | null;
  /** Optional short intent summary; default monitor title + topicPrompt/description */
  intentSummary?: string | null;
};

const VECTOR_LIMIT = 400;
const SYNC_EMBED_CAP = 60;
const SYNC_EMBED_SCAN_CAP = 240;
const SYNC_EMBED_TIMEOUT_MS = 12_000;

type PrimaryLeanItem = {
  _id: unknown;
  title?: string | null;
  summary?: string | null;
  publishedAt?: Date | null;
  timePrecision?: string | null;
  sourceId?: unknown;
  social?: Partial<FeedItemSocialMeta> | null;
};

type UnembeddedLeanItem = {
  _id: Types.ObjectId;
  sourceId: Types.ObjectId;
  title?: string | null;
  summary?: string | null;
  link?: string | null;
  itemKey?: string | null;
  publishedAt?: Date | null;
  social?: { authoredText?: string | null } | null;
};

export type CreationBaselineEvent =
  | { type: 'search' }
  | { type: 'admitted'; count: number; titles: string[] }
  | { type: 'group' }
  | { type: 'grouped'; titles: string[] }
  | { type: 'empty' }
  | { type: 'no_groups'; count: number };

type Candidate = {
  id: string;
  title: string;
  summary: string;
  sourceId: string;
  sourceName: string;
  publishedAt: Date;
  timePrecision: 'instant' | 'day';
  score: number | null;
  social: Partial<FeedItemSocialMeta> | null;
  socialSourceMissingMeta: boolean;
};

@Injectable()
export class CreationBaselineService {
  private readonly logger: ReturnType<LoggerService['createLogger']>;

  constructor(
    @InjectModel(Monitor.name) private readonly monitorModel: Model<MonitorDocument>,
    @InjectModel(FeedItem.name) private readonly feedItemModel: Model<FeedItemDocument>,
    @InjectModel(Source.name) private readonly sourceModel: Model<SourceDocument>,
    private readonly vectorStore: VectorStoreService,
    private readonly llm: LlmRouterService,
    private readonly developments: DevelopmentsService,
    loggerService: LoggerService,
    @Optional() private readonly embeddings?: FeedSimEmbeddingService,
    @Optional() private readonly incrementalCluster?: FeedIncrementalClusterService,
    @Optional() private readonly userPreferences?: UserPreferencesService,
  ) {
    this.logger = loggerService.createLogger(CreationBaselineService.name);
  }

  /**
   * After binding source: one-shot segment ~90d in-library items into developments. No push.
   * For recently ingested external-search items not yet embedded, run controlled micro-batch embed (≤60) to avoid false kills from missing vectors.
   */
  async build(
    monitorId: string,
    onProgress?: (event: CreationBaselineEvent) => Promise<void> | void,
    opts?: CreationBaselineBuildOpts,
  ): Promise<{ admitted: number; developments: number }> {
    const empty = { admitted: 0, developments: 0 };
    const progress = async (event: CreationBaselineEvent) => {
      if (!onProgress) return;
      await onProgress(event);
    };
    if (!Types.ObjectId.isValid(monitorId)) return empty;
    const monitor = await this.monitorModel.findById(monitorId).exec();
    if (!monitor || monitor.deletedAt) return empty;
    const sourceIds = (monitor.sourceIds ?? []).map((id) => String(id));
    if (!sourceIds.length) return empty;

    const locale = resolveBaselinePersistLocale(opts?.locale);
    const intentSummary = resolveBaselineIntentSummary({
      title: monitor.title,
      topicPrompt: monitor.topicPrompt,
      description: monitor.description,
      intentSummary: opts?.intentSummary,
    });
    const criteriaPrompt = resolveEffectiveCriteriaPrompt(
      monitor.judge,
      monitor.criteriaPromptDefault,
    );

    const periodEnd = new Date();
    const periodStart = new Date(periodEnd.getTime() - BASELINE_WINDOW_MS);
    await progress({ type: 'search' });
    await this.syncEmbedUnembeddedForSources(
      monitorId,
      sourceIds,
      monitor.entities,
      periodStart,
      periodEnd,
    );
    const admitted = await this.admitCandidates(monitor, sourceIds, periodStart, periodEnd);

    if (!admitted.length) {
      this.logger.log(`event=creation_baseline_empty monitorId=${monitorId}`);
      await progress({ type: 'empty' });
      return empty;
    }
    await progress({
      type: 'admitted',
      count: admitted.length,
      titles: admitted.slice(0, 3).map((row) => row.title),
    });

    const indexToItemId = new Map(admitted.map((row, i) => [String(i + 1), row.id]));
    const catalogLines = admitted.map((row, i) =>
      formatBaselineCatalogLine(i + 1, {
        publishedAt: row.publishedAt,
        sourceName: row.sourceName,
        title: row.title,
        summary: row.summary,
      }),
    );
    await progress({ type: 'group' });
    const completion = await this.llm.completeJsonForTask<{
      conclusion?: string;
      developments?: unknown[];
    }>(
      'heng',
      buildBaselineGroupSystemPrompt(locale),
      buildBaselineGroupUserPrompt({
        title: String(monitor.title ?? ''),
        intentSummary,
        criteriaPrompt,
        catalogLines,
      }),
      { monitorId },
      { schemaKey: 'baselineDevelopments' },
    );
    const parsedGroups = normalizeBaselineGroups(completion.data, indexToItemId);
    const byId = new Map(admitted.map((row) => [row.id, row]));
    const evidenceById = new Map(
      admitted.map((row) => [
        row.id,
        { publishedAt: row.publishedAt, timePrecision: row.timePrecision },
      ]),
    );
    const groups = selectNewestBaselineGroups(parsedGroups, evidenceById, periodEnd);
    if (parsedGroups.length > groups.length) {
      this.logger.log(
        `event=creation_baseline_trim_oldest monitorId=${monitorId} parsed=${parsedGroups.length} kept=${groups.length}`,
      );
    }
    if (!groups.length) {
      this.logger.warn(
        `event=creation_baseline_no_groups monitorId=${monitorId} admitted=${admitted.length}`,
      );
      await progress({ type: 'no_groups', count: admitted.length });
      return { admitted: admitted.length, developments: 0 };
    }
    await progress({
      type: 'grouped',
      titles: groups.map((group) => group.title),
    });

    const developmentIds: string[] = [];
    for (const group of groups) {
      const evidence = group.itemIds.map((id) => byId.get(id)).filter((row): row is Candidate => !!row);
      const evidenceItemIds = [...group.itemIds];
      const { occurredAt, timePrecision, usedPeriodEndFallback } = resolveBaselineOccurredAt({
        evidenceTimes: evidence.map((row) => ({
          publishedAt: row.publishedAt,
          timePrecision: row.timePrecision,
        })),
        occurredOn: group.occurredOn,
        periodEnd,
      });
      if (usedPeriodEndFallback) {
        this.logger.warn(
          `event=creation_baseline_occurred_at_fallback monitorId=${monitorId} key=${group.key} reason=unparseable_occurredOn`,
        );
      }
      const saved = await this.developments.upsertAuthoredByScope({
        monitorId,
        userId: String(monitor.userId),
        title: group.title,
        summary: group.summary,
        evidenceItemIds,
        primaryEvidenceItemId: evidenceItemIds[0] ?? null,
        mergeScopeKey: `bl:${group.key}`,
        occurredAt,
        timelineAt: occurredAt,
        timePrecision,
        lastMeaningfulAt: occurredAt,
        locale,
        mergeMode: 'upsert_text',
      });
      developmentIds.push(saved.development.id);
    }
    this.logger.log(
      `event=creation_baseline_done monitorId=${monitorId} locale=${locale} admitted=${admitted.length} developments=${developmentIds.length}`,
    );
    return { admitted: admitted.length, developments: developmentIds.length };
  }

  /**
   * Two-phase settlement: after external social source first fetch (or 3-minute timeout), idempotently converge catching_up.
   */
  async settleCatchup(monitorId: string): Promise<{
    settled: boolean;
    admitted: number;
    developments: number;
    attached: number;
  }> {
    const noop = { settled: false, admitted: 0, developments: 0, attached: 0 };
    if (!Types.ObjectId.isValid(monitorId)) return noop;
    const monitor = await this.monitorModel.findById(monitorId).exec();
    if (!monitor || monitor.deletedAt) return noop;
    if (String(monitor.baselineStatus ?? '') !== 'catching_up') {
      return noop;
    }

    const allSourceIds = (monitor.sourceIds ?? []).map((id) => String(id));
    const catchupIds = ((monitor as { baselineCatchupSourceIds?: unknown[] }).baselineCatchupSourceIds ?? [])
      .map((id) => String(id ?? '').trim())
      .filter((id) => allSourceIds.includes(id));
    const targetSourceIds = catchupIds.length ? catchupIds : allSourceIds;

    const rawLocale = this.userPreferences
      ? await this.userPreferences.getLocaleOrDefault(String(monitor.userId))
      : undefined;
    const locale = resolveBaselinePersistLocale(rawLocale);

    const existingList = await this.developments.listForMonitor(monitorId, {
      page: 1,
      pageSize: 80,
      recentHours: 2160,
    });

    // If phase one produced no developments, a full build is fine (single LLM)
    if (!existingList.items.length) {
      const built = await this.build(monitorId, undefined, { locale });
      await this.finalizeBaselineStatusDoc(
        monitorId,
        built.admitted,
        built.developments,
      );
      return {
        settled: true,
        admitted: built.admitted,
        developments: built.developments,
        attached: 0,
      };
    }

    const periodEnd = new Date();
    const periodStart = new Date(periodEnd.getTime() - BASELINE_WINDOW_MS);
    await this.syncEmbedUnembeddedForSources(
      monitorId,
      targetSourceIds,
      monitor.entities,
      periodStart,
      periodEnd,
    );

    const boundSet = new Set<string>();
    for (const dev of existingList.items) {
      for (const eid of dev.evidenceItemIds ?? []) {
        boundSet.add(String(eid));
      }
    }

    const admittedAll = await this.admitCandidates(
      monitor,
      targetSourceIds,
      periodStart,
      periodEnd,
    );
    const freshAdmitted = admittedAll.filter((row) => !boundSet.has(row.id));

    if (!freshAdmitted.length) {
      await this.finalizeBaselineStatusDoc(
        monitorId,
        existingList.items.length,
        existingList.items.length,
      );
      this.logger.log(
        `event=creation_baseline_catchup_no_new_items monitorId=${monitorId}`,
      );
      return { settled: true, admitted: 0, developments: 0, attached: 0 };
    }

    const existingTokenToId = new Map<string, string>();
    const existingLines = existingList.items.slice(0, 40).map((dev, idx) => {
      const token = `E${idx + 1}`;
      existingTokenToId.set(token, dev.id);
      return `${token} | ${dev.occurredAt || ''} | ${String(dev.title ?? '').replace(/\s+/g, ' ').trim()}`;
    });
    const indexToItemId = new Map(freshAdmitted.map((row, i) => [String(i + 1), row.id]));
    const catalogLines = freshAdmitted.map((row, i) =>
      formatBaselineCatalogLine(i + 1, {
        publishedAt: row.publishedAt,
        sourceName: row.sourceName,
        title: row.title,
        summary: row.summary,
      }),
    );
    const intentSummary = resolveBaselineIntentSummary({
      title: monitor.title,
      topicPrompt: monitor.topicPrompt,
      description: monitor.description,
    });
    const criteriaPrompt = resolveEffectiveCriteriaPrompt(
      monitor.judge,
      monitor.criteriaPromptDefault,
    );

    let attachedCount = 0;
    let createdCount = 0;
    try {
      const completion = await this.llm.completeJsonForTask<Record<string, unknown>>(
        'heng',
        buildBaselineCatchupSystemPrompt(locale),
        buildBaselineCatchupUserPrompt({
          title: String(monitor.title ?? ''),
          intentSummary,
          criteriaPrompt,
          existingLines,
          catalogLines,
        }),
        { monitorId },
        { schemaKey: 'baselineCatchupDevelopments' },
      );

      const { attachments, groups: parsedGroups } = normalizeBaselineCatchupOutput(
        completion.data,
        existingTokenToId,
        indexToItemId,
      );
      const byId = new Map(freshAdmitted.map((row) => [row.id, row]));

      for (const att of attachments) {
        const evidence = att.itemIds
          .map((id) => byId.get(id))
          .filter((row): row is Candidate => !!row);
        if (!evidence.length) continue;
        const { occurredAt, timePrecision } = resolveBaselineOccurredAt({
          evidenceTimes: evidence.map((row) => ({
            publishedAt: row.publishedAt,
            timePrecision: row.timePrecision,
          })),
          occurredOn: null,
          periodEnd,
        });
        await this.developments.merge(att.developmentId, monitorId, {
          evidenceItemIds: att.itemIds,
          occurredAt,
          timelineAt: occurredAt,
          timePrecision,
          evidencePublishedAt: occurredAt,
          recordMeaningfulUpdate: false,
        });
        attachedCount += att.itemIds.length;
      }

      const evidenceById = new Map(
        freshAdmitted.map((row) => [
          row.id,
          { publishedAt: row.publishedAt, timePrecision: row.timePrecision },
        ]),
      );
      const groups = selectNewestBaselineGroups(parsedGroups, evidenceById, periodEnd);
      for (const group of groups) {
        const evidence = group.itemIds
          .map((id) => byId.get(id))
          .filter((row): row is Candidate => !!row);
        const evidenceItemIds = [...group.itemIds];
        const { occurredAt, timePrecision } = resolveBaselineOccurredAt({
          evidenceTimes: evidence.map((row) => ({
            publishedAt: row.publishedAt,
            timePrecision: row.timePrecision,
          })),
          occurredOn: group.occurredOn,
          periodEnd,
        });
        await this.developments.upsertAuthoredByScope({
          monitorId,
          userId: String(monitor.userId),
          title: group.title,
          summary: group.summary,
          evidenceItemIds,
          primaryEvidenceItemId: evidenceItemIds[0] ?? null,
          mergeScopeKey: `bl:${group.key}`,
          occurredAt,
          timelineAt: occurredAt,
          timePrecision,
          lastMeaningfulAt: occurredAt,
          locale,
          mergeMode: 'upsert_text',
        });
        createdCount += 1;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `event=creation_baseline_catchup_llm_failed monitorId=${monitorId} err=${msg.slice(0, 200)}`,
      );
    }

    await this.finalizeBaselineStatusDoc(
      monitorId,
      freshAdmitted.length,
      createdCount + attachedCount,
    );
    this.logger.log(
      `event=creation_baseline_catchup_settled monitorId=${monitorId} freshAdmitted=${freshAdmitted.length} attached=${attachedCount} created=${createdCount}`,
    );
    return {
      settled: true,
      admitted: freshAdmitted.length,
      developments: createdCount,
      attached: attachedCount,
    };
  }

  private async finalizeBaselineStatusDoc(
    monitorId: string,
    rematchCandidates: number,
    rematchEnqueued: number,
  ): Promise<void> {
    if (!Types.ObjectId.isValid(monitorId)) return;
    const developmentCount = await this.developments.countForMonitor(monitorId);
    let baselineStatus: 'ready' | 'empty' | 'limited' = 'ready';
    if (developmentCount <= 0 && rematchCandidates <= 0) {
      baselineStatus = 'empty';
    } else if (developmentCount <= 0 && rematchEnqueued <= 0) {
      baselineStatus = 'limited';
    }
    const productStatus =
      baselineStatus === 'empty' ? 'insufficient_evidence' : 'watching';
    await this.monitorModel
      .updateOne(
        { _id: new Types.ObjectId(monitorId), deletedAt: null },
        {
          $set: {
            baselineStatus,
            baselineCatchupSourceIds: [],
            baselineCatchupUntil: null,
            createStep: 'done',
            productStatus,
            historySeededAt: new Date(),
          },
        },
      )
      .exec();
  }

  /**
   * Run controlled sync micro-batch embed on recent unembedded items for bound sources (cap 60, round-robin across sources, 12s timeout with degrade).
   */
  private async syncEmbedUnembeddedForSources(
    monitorId: string,
    sourceIds: string[],
    entities: string[] | null | undefined,
    periodStart: Date,
    periodEnd: Date,
  ): Promise<number> {
    if (
      !this.embeddings?.isEnabled() ||
      !this.vectorStore.isEnabled() ||
      !this.incrementalCluster
    ) {
      return 0;
    }
    const sourceOids = [
      ...new Set(sourceIds.filter((id) => Types.ObjectId.isValid(id))),
    ].map((id) => new Types.ObjectId(id));
    if (!sourceOids.length) return 0;

    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      const work = async (): Promise<number> => {
        const rawItems = (await this.feedItemModel
          .find({
            sourceId: { $in: sourceOids },
            publishedAt: { $gte: periodStart, $lte: periodEnd },
            $or: [{ pipelineStatus: null }, { pipelineStatus: { $exists: false } }],
          })
          .sort({ publishedAt: -1 })
          .limit(SYNC_EMBED_SCAN_CAP)
          .select({
            _id: 1,
            sourceId: 1,
            title: 1,
            summary: 1,
            link: 1,
            itemKey: 1,
            publishedAt: 1,
            social: 1,
          })
          .lean()
          .exec()) as unknown as UnembeddedLeanItem[];
        if (!rawItems.length) return 0;

        const picked = this.pickRoundRobinForSyncEmbed(rawItems, entities, SYNC_EMBED_CAP);
        if (!picked.length) return 0;

        const texts = picked.map((it) =>
          buildFeedItemEmbeddingText({
            title: String(it.title ?? ''),
            summary: String(it.summary ?? ''),
            social: it.social?.authoredText
              ? { authoredText: String(it.social.authoredText) }
              : null,
          }),
        );

        const vectors = await this.embeddings!.embedBatch(texts, {
          textType: EMBEDDING_TEXT_TYPE.Document,
        });

        const validRows: Array<{
          item: UnembeddedLeanItem;
          vector: number[];
          publishedAt: Date;
        }> = [];
        for (let i = 0; i < picked.length; i++) {
          const vec = vectors[i];
          if (!vec?.length) continue;
          const pub =
            picked[i]!.publishedAt instanceof Date
              ? picked[i]!.publishedAt!
              : periodEnd;
          validRows.push({ item: picked[i]!, vector: vec, publishedAt: pub });
        }
        if (!validRows.length) return 0;

        const clusterById = await this.incrementalCluster!.resolveBatchAndPersist(
          validRows.map((r) => ({
            feedItemId: r.item._id,
            publishedAt: r.publishedAt,
            titleVector: r.vector,
          })),
        );

        const qdrantEntries = validRows.map((r) => {
          const id = String(r.item._id);
          const clusterId = String(clusterById.get(id) ?? r.item._id);
          const payload: FeedItemPayload = {
            feedItemId: id,
            sourceId: String(r.item.sourceId),
            publishedAt: r.publishedAt.getTime(),
            title: String(r.item.title ?? '').slice(0, 200),
            link: String(r.item.link ?? ''),
            itemKey: String(r.item.itemKey ?? ''),
            embeddingKind: 'full',
            clusterId,
          };
          return { id, vector: r.vector, payload };
        });

        await this.vectorStore.upsertFeedItemsBatch(qdrantEntries);
        this.logger.log(
          `event=creation_baseline_sync_embed monitorId=${monitorId} embedded=${validRows.length} scanned=${rawItems.length}`,
        );
        return validRows.length;
      };

      const timeoutPromise = new Promise<number>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('baseline_sync_embed_timeout')),
          SYNC_EMBED_TIMEOUT_MS,
        );
      });

      return await Promise.race([work(), timeoutPromise]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `event=creation_baseline_sync_embed_degraded monitorId=${monitorId} err=${msg.slice(0, 180)}`,
      );
      return 0;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private pickRoundRobinForSyncEmbed(
    items: UnembeddedLeanItem[],
    entities: string[] | null | undefined,
    cap: number,
  ): UnembeddedLeanItem[] {
    if (items.length <= cap) return items;
    const bySource = new Map<string, UnembeddedLeanItem[]>();
    for (const item of items) {
      const sid = String(item.sourceId);
      let list = bySource.get(sid);
      if (!list) {
        list = [];
        bySource.set(sid, list);
      }
      list.push(item);
    }
    for (const list of bySource.values()) {
      list.sort((a, b) => {
        const hitA = textHardHitsCoreEntities(
          `${String(a.title ?? '')}\n${String(a.summary ?? '')}`,
          entities,
        )
          ? 1
          : 0;
        const hitB = textHardHitsCoreEntities(
          `${String(b.title ?? '')}\n${String(b.summary ?? '')}`,
          entities,
        )
          ? 1
          : 0;
        if (hitB !== hitA) return hitB - hitA;
        const ta = a.publishedAt instanceof Date ? a.publishedAt.getTime() : 0;
        const tb = b.publishedAt instanceof Date ? b.publishedAt.getTime() : 0;
        return tb - ta;
      });
    }

    const buckets = [...bySource.values()];
    const out: UnembeddedLeanItem[] = [];
    let depth = 0;
    while (out.length < cap) {
      let addedInRound = false;
      for (const bucket of buckets) {
        if (depth < bucket.length) {
          out.push(bucket[depth]!);
          addedInRound = true;
          if (out.length >= cap) break;
        }
      }
      if (!addedInRound) break;
      depth += 1;
    }
    return out;
  }

  private async admitCandidates(
    monitor: MonitorDocument,
    sourceIds: string[],
    periodStart: Date,
    periodEnd: Date,
  ): Promise<Candidate[]> {
    const scoreById = new Map<string, number>();
    if (this.vectorStore.isEnabled()) {
      const monitorVec = await this.vectorStore.getMonitorVector(String(monitor._id));
      if (monitorVec?.length) {
        const hits = await this.vectorStore.searchFeedItemsByMonitorVectorBound(
          monitorVec,
          periodStart.getTime(),
          periodEnd.getTime(),
          sourceIds,
          VECTOR_LIMIT,
          ENTITY_HIT_MIN_SEMANTIC,
        );
        for (const hit of hits) scoreById.set(hit.feedItemId, hit.score);
      }
    }

    const primaryBindings = primarySubjectFeedBindings(monitor.sourceBindings, sourceIds).filter(
      (row) => Types.ObjectId.isValid(row.sourceId),
    );
    const primaryIds = primaryBindings.map((row) => row.sourceId);
    const socialIds = await this.socialSourceIds([...sourceIds, ...primaryIds]);
    const vectorIds = [...scoreById.keys()].filter((id) => Types.ObjectId.isValid(id));
    const [vectorItems, primaryItems] = await Promise.all([
      vectorIds.length
        ? this.feedItemModel
            .find({ _id: { $in: vectorIds.map((id) => new Types.ObjectId(id)) } })
            .select({ title: 1, summary: 1, publishedAt: 1, timePrecision: 1, sourceId: 1, social: 1 })
            .lean()
            .exec()
        : Promise.resolve([] as PrimaryLeanItem[]),
      this.loadPrimaryBaselineItems(primaryBindings, periodStart, periodEnd, vectorIds),
    ]);

    const names = await this.sourceNames(
      [...vectorItems, ...primaryItems].map((row) => String(row.sourceId ?? '')),
    );
    const terms = resolveAdmissionTerms({
      entities: monitor.entities,
      keywords: monitor.keywords,
    });
    const ranked: Array<Candidate & { rank: number }> = [];
    for (const row of [...vectorItems, ...primaryItems]) {
      const id = String(row._id);
      const sourceId = String(row.sourceId ?? '');
      const score = scoreById.get(id) ?? null;
      const social = (row.social as Partial<FeedItemSocialMeta> | null) ?? null;
      const admission = decideAdmission({
        bindings: monitor.sourceBindings,
        sourceIds,
        sourceId,
        minCosine: monitor.minCosine,
        judge: monitor.judge,
        itemVec: null,
        monitorVec: null,
        precomputedSemanticScore: score,
        socialMeta: social,
        socialSourceMissingMeta: !social && socialIds.has(sourceId),
        title: String(row.title ?? ''),
        summary: String(row.summary ?? ''),
        entities: terms.entities,
        keywords: terms.keywords,
      });
      if (!admission.admitted) continue;
      const publishedAt = row.publishedAt instanceof Date ? row.publishedAt : periodEnd;
      const timePrecision = row.timePrecision === 'day' ? 'day' : 'instant';
      const primary = admission.reasons.includes('primary_authored');
      ranked.push({
        id,
        title: String(row.title ?? ''),
        summary: String(row.summary ?? ''),
        sourceId,
        sourceName: names.get(sourceId) || sourceId,
        publishedAt,
        timePrecision,
        score,
        social,
        socialSourceMissingMeta: !social && socialIds.has(sourceId),
        rank: primary ? 1 : (score ?? 0),
      });
    }
    ranked.sort((a, b) => b.rank - a.rank || b.publishedAt.getTime() - a.publishedAt.getTime());
    return ranked.slice(0, BASELINE_ADMIT_CAP).map(({ rank: _rank, ...row }) => row);
  }

  /**
   * Fetch recent-window items per primary-entity source (PRIMARY_LIMIT_PER_SOURCE each), per feedStrictness
   * Exclude sourceFeedEligible=false on the query side so reposts do not fill the shared limit.
   */
  private async loadPrimaryBaselineItems(
    primaryBindings: Array<{ sourceId: string; feedStrictness: MonitorFeedStrictness }>,
    periodStart: Date,
    periodEnd: Date,
    excludeIds: string[],
  ): Promise<PrimaryLeanItem[]> {
    if (!primaryBindings.length) return [];
    const excludeOids = excludeIds
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));
    const batches = await Promise.all(
      primaryBindings.map(async (binding) => {
        const filter: Record<string, unknown> = {
          sourceId: new Types.ObjectId(binding.sourceId),
          publishedAt: { $gte: periodStart, $lte: periodEnd },
        };
        const eligible = primaryBaselineFeedEligibleFilter(binding.feedStrictness);
        if (eligible) Object.assign(filter, eligible);
        if (excludeOids.length) filter._id = { $nin: excludeOids };
        return this.feedItemModel
          .find(filter)
          .sort({ publishedAt: -1 })
          .limit(PRIMARY_LIMIT_PER_SOURCE)
          .select({ title: 1, summary: 1, publishedAt: 1, timePrecision: 1, sourceId: 1, social: 1 })
          .lean()
          .exec();
      }),
    );
    return batches.flat() as PrimaryLeanItem[];
  }

  private async socialSourceIds(ids: string[]): Promise<Set<string>> {
    const unique = [...new Set(ids.filter((id) => Types.ObjectId.isValid(id)))];
    if (!unique.length) return new Set();
    const rows = await this.sourceModel
      .find({
        _id: { $in: unique.map((id) => new Types.ObjectId(id)) },
        kind: 'social',
      })
      .select({ _id: 1 })
      .lean()
      .exec();
    return new Set(rows.map((row) => String(row._id)));
  }

  private async sourceNames(ids: string[]): Promise<Map<string, string>> {
    const unique = [...new Set(ids.filter((id) => Types.ObjectId.isValid(id)))];
    if (!unique.length) return new Map();
    const rows = await this.sourceModel
      .find({ _id: { $in: unique.map((id) => new Types.ObjectId(id)) } })
      .select({ displayName: 1 })
      .lean()
      .exec();
    return new Map(rows.map((row) => [String(row._id), String(row.displayName ?? '')]));
  }
}
