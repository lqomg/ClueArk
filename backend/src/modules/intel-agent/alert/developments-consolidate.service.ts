import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { cosineSimilarity } from '../../feed-items/feed-similarity.util';
import { Monitor, MonitorDocument } from '../../monitors/schemas/monitor.schema';
import { LoggerService } from '../../logger';
import { VectorStoreService } from '../../vector-store/vector-store.service';
import { DevelopmentsService } from '../developments/developments.service';
import { normalizeTopicScope } from '../../monitors/topic-scope.util';
import { normalizeMonitorJudge } from '../../monitors/monitor-judge.util';
import { COLD_START } from './cold-start.defaults';
import { AuthorDevelopmentService } from './author-development.service';
import {
  listUnmergedGrayZonePairs,
  planDevelopmentConsolidations,
  type ConsolidateDevelopmentRow,
  type ConsolidateEdge,
} from './soft-merge.util';

export type DevelopmentConsolidationEdgeView = ConsolidateEdge & {
  keeperTitle: string;
  loserTitle: string;
  score: number | null;
};

export type DevelopmentConsolidationGrayPair = {
  keeperId: string;
  loserId: string;
  keeperTitle: string;
  loserTitle: string;
  score: number;
};

export type DevelopmentConsolidationPreview = {
  monitorId: string;
  scanned: number;
  grayZone: boolean;
  grayZonePairsConsidered: number;
  edges: DevelopmentConsolidationEdgeView[];
  grayZonePairs: DevelopmentConsolidationGrayPair[];
};

export type DevelopmentConsolidationApplyResult = DevelopmentConsolidationPreview & {
  merged: number;
  notified: false;
};

@Injectable()
export class DevelopmentsConsolidateService {
  private readonly logger: LoggerService;

  constructor(
    @InjectModel(Monitor.name) private readonly monitorModel: Model<MonitorDocument>,
    private readonly developments: DevelopmentsService,
    private readonly vectorStore: VectorStoreService,
    private readonly authorDevelopment: AuthorDevelopmentService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(DevelopmentsConsolidateService.name);
  }

  async preview(
    monitorId: string,
    opts: { grayZone?: boolean; cap?: number } = {},
  ): Promise<DevelopmentConsolidationPreview> {
    const { monitor, rows, excludeTerms } = await this.loadRows(monitorId, opts.cap);
    const identityEdges = planDevelopmentConsolidations(rows, {
      windowHours: COLD_START.softMergeWindowHours,
      minCosine: COLD_START.nearDupMinCosine,
      minTitleJaccard: COLD_START.titleNearDupMinJaccard,
      minSharedTokens: COLD_START.titleNearDupMinSharedTokens,
      excludeTerms,
    });
    const grayZone = opts.grayZone === true;
    const grayPairs = listUnmergedGrayZonePairs(rows, identityEdges, {
      windowHours: COLD_START.softMergeWindowHours,
      minScore: COLD_START.softMergeRecallMinCosine,
      maxScoreExclusive: COLD_START.nearDupMinCosine,
      limit: COLD_START.consolidateGrayZonePairCap,
    });
    const byId = new Map(rows.map((r) => [r.id, r]));
    let llmEdges: ConsolidateEdge[] = [];
    if (grayZone) {
      llmEdges = await this.proposeGrayZoneEdges(monitor, byId, grayPairs);
    }
    const scoreByPair = new Map(
      grayPairs.map((p) => [`${p.keeperId}:${p.loserId}`, p.score]),
    );
    const edges = [...identityEdges, ...llmEdges].map((edge) =>
      this.toEdgeView(edge, byId, scoreByPair),
    );
    return {
      monitorId,
      scanned: rows.length,
      grayZone,
      grayZonePairsConsidered: grayPairs.length,
      edges,
      grayZonePairs: grayPairs.map((p) => ({
        keeperId: p.keeperId,
        loserId: p.loserId,
        keeperTitle: byId.get(p.keeperId)?.title ?? '',
        loserTitle: byId.get(p.loserId)?.title ?? '',
        score: p.score,
      })),
    };
  }

  async apply(
    monitorId: string,
    opts: { grayZone?: boolean; cap?: number } = {},
  ): Promise<DevelopmentConsolidationApplyResult> {
    const preview = await this.preview(monitorId, opts);
    const deleted = new Set<string>();
    let merged = 0;
    for (const edge of preview.edges) {
      if (deleted.has(edge.keeperId) || deleted.has(edge.loserId)) continue;
      const loser = await this.developments.getOne(monitorId, edge.loserId);
      if (!loser) continue;
      const extraScope =
        loser.mergeScopeKey && Types.ObjectId.isValid(loser.mergeScopeKey)
          ? [loser.mergeScopeKey]
          : [];
      const mergedDoc = await this.developments.merge(edge.keeperId, monitorId, {
        evidenceItemIds: loser.evidenceItemIds,
        clusterIds: [...(loser.clusterIds ?? []), ...extraScope],
      });
      if (!mergedDoc) continue;
      const ok = await this.developments.deleteById(edge.loserId, monitorId);
      if (ok) {
        deleted.add(edge.loserId);
        merged += 1;
      }
    }
    this.logger.log(
      `event=development_consolidate_apply monitorId=${monitorId} scanned=${preview.scanned} planned=${preview.edges.length} merged=${merged} grayZone=${preview.grayZone} notified=false`,
    );
    return { ...preview, merged, notified: false };
  }

  private async loadRows(
    monitorId: string,
    cap?: number,
  ): Promise<{
    monitor: MonitorDocument;
    rows: ConsolidateDevelopmentRow[];
    excludeTerms: string[];
  }> {
    if (!Types.ObjectId.isValid(monitorId)) {
      throw new NotFoundException('monitor_not_found');
    }
    const monitor = await this.monitorModel.findById(monitorId).exec();
    if (!monitor) throw new NotFoundException('monitor_not_found');
    const limit = Math.min(
      Math.max(Math.floor(cap ?? COLD_START.consolidateAdminCap) || COLD_START.consolidateAdminCap, 1),
      300,
    );
    const listed = await this.developments.listForConsolidate(monitorId, limit);
    const primaryIds = listed
      .map((r) => r.primaryEvidenceItemId)
      .filter((id): id is string => !!id && Types.ObjectId.isValid(id));
    const vecMap = primaryIds.length
      ? await this.vectorStore.getFeedItemVectors(primaryIds)
      : new Map<string, number[]>();
    const excludeTerms = Array.isArray(monitor.entities) ? (monitor.entities as string[]) : [];
    const rows: ConsolidateDevelopmentRow[] = listed.map((r) => ({
      id: r.id,
      mergeScopeKey: String(r.mergeScopeKey ?? ''),
      title: r.title,
      summary: r.summary,
      timelineAtMs: Date.parse(r.timelineAt || r.occurredAt) || 0,
      evidenceItemIds: r.evidenceItemIds ?? [],
      clusterIds: r.clusterIds ?? [],
      primaryEvidenceItemId: r.primaryEvidenceItemId,
      vector: r.primaryEvidenceItemId ? vecMap.get(r.primaryEvidenceItemId) ?? null : null,
    }));
    return { monitor, rows, excludeTerms };
  }

  private toEdgeView(
    edge: ConsolidateEdge,
    byId: Map<string, ConsolidateDevelopmentRow>,
    scoreByPair: Map<string, number>,
  ): DevelopmentConsolidationEdgeView {
    const keeper = byId.get(edge.keeperId);
    const loser = byId.get(edge.loserId);
    return {
      ...edge,
      keeperTitle: keeper?.title ?? '',
      loserTitle: loser?.title ?? '',
      score:
        scoreByPair.get(`${edge.keeperId}:${edge.loserId}`) ??
        pairCosine(keeper, loser),
    };
  }

  private async proposeGrayZoneEdges(
    monitor: MonitorDocument,
    byId: Map<string, ConsolidateDevelopmentRow>,
    pairs: Array<{ keeperId: string; loserId: string; score: number }>,
  ): Promise<ConsolidateEdge[]> {
    const topicScope = normalizeTopicScope(monitor.topicScope);
    const userId = String(monitor.userId ?? '');
    const results: Array<ConsolidateEdge | null> = new Array(pairs.length).fill(null);
    const concurrency = 3;
    let cursor = 0;
    const worker = async () => {
      while (cursor < pairs.length) {
        const idx = cursor++;
        const pair = pairs[idx];
        const keeper = byId.get(pair.keeperId);
        const loser = byId.get(pair.loserId);
        if (!keeper || !loser) continue;
        try {
          const chosen = await this.authorDevelopment.chooseAttach({
            monitorId: String(monitor._id),
            userId,
            feedItemId: loser.primaryEvidenceItemId || loser.id,
            monitorTitle: String(monitor.title ?? ''),
            topicPrompt: String(monitor.topicPrompt ?? ''),
            topicScope,
            title: loser.title,
            summary: loser.summary,
            quote: '',
            judge: normalizeMonitorJudge(monitor.judge),
            promptDefault: String(monitor.criteriaPromptDefault ?? ''),
            candidates: [{ id: keeper.id, title: keeper.title, summary: keeper.summary }],
          });
          if (chosen.ok && chosen.attachDevelopmentId === keeper.id) {
            results[idx] = {
              keeperId: keeper.id,
              loserId: loser.id,
              reason: 'llm',
            };
          }
        } catch (error) {
          const msg = error instanceof Error ? error.message : String(error);
          this.logger.warn(
            `event=development_consolidate_gray_zone_fail monitorId=${String(monitor._id)} keeper=${keeper.id} loser=${loser.id} err=${msg.slice(0, 200)}`,
          );
        }
      }
    };
    if (pairs.length) {
      await Promise.all(
        Array.from({ length: Math.min(concurrency, pairs.length) }, () => worker()),
      );
    }
    return results.filter((edge): edge is ConsolidateEdge => edge != null);
  }
}

function pairCosine(
  a?: ConsolidateDevelopmentRow,
  b?: ConsolidateDevelopmentRow,
): number | null {
  const va = a?.vector;
  const vb = b?.vector;
  if (!Array.isArray(va) || !Array.isArray(vb) || !va.length || va.length !== vb.length) {
    return null;
  }
  const score = cosineSimilarity(va, vb);
  return Number.isFinite(score) ? score : null;
}
