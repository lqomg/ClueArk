import { forwardRef, Inject, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { LoggerService } from '../logger';
import { FeedSimEmbeddingService } from '../feed-items/feed-sim-embedding.service';
import {
  EMBEDDING_TEXT_TYPE,
  MONITOR_RETRIEVAL_INSTRUCT,
  SOURCE_SELECTION_INSTRUCT,
} from '../feed-items/feed-embedding.types';
import { VectorStoreService } from '../vector-store/vector-store.service';
import { SourcesService } from '../sources/sources.service';
import { loadHengRuntimeConfig } from '../llm/llm-env.config';
import { runHengWebSearch } from '../heng/heng-web-remote.util';
import { Monitor, MonitorDocument } from './schemas/monitor.schema';
import { SourceSelectionService, type SourceSelectionIntent } from './source-selection.service';
import { MonitorsService } from './monitors.service';
import { isWeakPrimaryCandidate } from './monitor-weak-primary.util';
import { normalizeMonitorTrackMode } from './monitor-track.types';

const MAX_BIND_ADD = 8;
const MAX_SUGGEST = 2;
const REPAIR_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

function notDeletedFilter(): Record<string, unknown> {
  return { $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }] };
}

function cleanList(raw: unknown, max: number): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    const s = String(item ?? '').trim();
    if (!s || out.includes(s)) continue;
    out.push(s.slice(0, 80));
    if (out.length >= max) break;
  }
  return out;
}

@Injectable()
export class MonitorCoverageRepairService {
  private readonly logger: LoggerService;

  constructor(
    @InjectModel(Monitor.name) private readonly monitorModel: Model<MonitorDocument>,
    private readonly monitors: MonitorsService,
    private readonly sourceSelection: SourceSelectionService,
    @Inject(forwardRef(() => SourcesService)) private readonly sources: SourcesService,
    private readonly embeddings: FeedSimEmbeddingService,
    private readonly vectorStore: VectorStoreService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(MonitorCoverageRepairService.name);
  }

  async repair(monitorId: string): Promise<Record<string, unknown>> {
    if (!Types.ObjectId.isValid(monitorId)) {
      return { ok: false, error: 'invalid_monitor_id' };
    }
    const mon = await this.monitorModel
      .findOne({ _id: new Types.ObjectId(monitorId), ...notDeletedFilter() })
      .select({
        userId: 1,
        title: 1,
        description: 1,
        entities: 1,
        keywords: 1,
        topicScope: 1,
        trackMode: 1,
        sourceIds: 1,
        coverageRepairAt: 1,
        criteriaPromptDefault: 1,
      })
      .lean()
      .exec();
    if (!mon) return { ok: false, error: 'monitor_not_found' };

    const lastRepair =
      mon.coverageRepairAt instanceof Date ? mon.coverageRepairAt.getTime() : 0;
    if (Date.now() - lastRepair < REPAIR_COOLDOWN_MS) {
      return { ok: true, skipped: true, reason: 'cooldown' };
    }

    const userId = String(mon.userId);
    const title = String(mon.title ?? '').trim();
    const description = String(mon.description ?? '').trim();
    const entities = cleanList(mon.entities, 15);
    const keywords = cleanList(mon.keywords, 20);
    const focus = cleanList(
      (mon as { topicScope?: { focus?: string[] } }).topicScope?.focus,
      8,
    );
    const trackMode = normalizeMonitorTrackMode(mon.trackMode);
    const bound = new Set(((mon.sourceIds ?? []) as unknown[]).map((id) => String(id)));

    let addedFromRecommend = 0;
    let suggested = 0;
    const primaryIds: string[] = [];
    const toBind: string[] = [];

    if (this.embeddings.isEnabled() && this.vectorStore.isEnabled()) {
      const intentText = [title, description, entities.join(' '), focus.join(' ')]
        .filter(Boolean)
        .join('\n')
        .slice(0, 1200);
      if (intentText.trim()) {
        try {
          const [queryVectors, monitorVectors] = await Promise.all([
            this.embeddings.embedBatch([intentText], {
              textType: EMBEDDING_TEXT_TYPE.Query,
              instruct: SOURCE_SELECTION_INSTRUCT,
            }),
            this.embeddings.embedBatch([intentText], {
              textType: EMBEDDING_TEXT_TYPE.Query,
              instruct: MONITOR_RETRIEVAL_INSTRUCT,
            }),
          ]);
          const queryVector = queryVectors[0];
          const monitorVector = monitorVectors[0];
          if (queryVector?.length && monitorVector?.length) {
            const intent: SourceSelectionIntent = {
              description: (description || title).slice(0, 500),
              keywords: [...new Set([...keywords, ...focus])].slice(0, 40),
              entities,
              tags: [],
              geoMarkets: [],
              verticals: [],
              industries: [],
              languages: [],
              contentTypes: [],
              sourceRoles: [],
              updateCadences: [],
              audiences: [],
            };
            const raw = await this.sourceSelection.selectCandidates({
              intent,
              queryVector,
              monitorVector,
              limit: 20,
            });
            const ranked = this.sourceSelection.rankForTrackMode(raw, trackMode, entities);
            for (const c of ranked) {
              if (bound.has(c.id) || toBind.includes(c.id)) continue;
              if (
                isWeakPrimaryCandidate({
                  displayName: c.displayName,
                })
              ) {
                continue;
              }
              toBind.push(c.id);
              if (
                primaryIds.length < 3 &&
                (c.kind === 'rss' || c.kind === 'social' || c.kind === 'web')
              ) {
                primaryIds.push(c.id);
              }
              if (toBind.length >= MAX_BIND_ADD) break;
            }
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          this.logger.warn(
            `event=coverage_repair_recommend_failed monitorId=${monitorId} err=${msg.slice(0, 200)}`,
          );
        }
      }
    }

    // Limited external search: title + RSS semantic search, at most 2 suggestions
    const webCfg = loadHengRuntimeConfig().webSearch;
    if (webCfg?.enabled && title) {
      const query = `${title} ${entities.slice(0, 2).join(' ')} RSS OR feed OR 订阅 OR atom`.slice(
        0,
        200,
      );
      const search = await runHengWebSearch(webCfg, query);
      if (search.ok) {
        for (const hit of search.results.slice(0, 6)) {
          if (suggested >= MAX_SUGGEST) break;
          const url = String(hit.url ?? '').trim();
          if (!url) continue;
          if (
            isWeakPrimaryCandidate({
              displayName: hit.title,
              url,
            })
          ) {
            continue;
          }
          try {
            const created = await this.sources.createSuggested({
              url,
              displayName: String(hit.title || title).slice(0, 120) || title,
              note: 'coverage_repair',
              monitorId,
              sessionId: `coverage-repair:${monitorId}`,
            });
            if (created.ok && created.sourceId) {
              suggested += 1;
              if (!bound.has(created.sourceId) && !toBind.includes(created.sourceId)) {
                toBind.push(created.sourceId);
              }
              if (
                created.kind !== 'web' ||
                !String(created.kind).includes('sitemap')
              ) {
                if (!primaryIds.includes(created.sourceId) && primaryIds.length < 3) {
                  primaryIds.push(created.sourceId);
                }
              }
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            this.logger.warn(
              `event=coverage_repair_suggest_failed monitorId=${monitorId} err=${msg.slice(0, 160)}`,
            );
          }
        }
      }
    }

    let bindOk = false;
    let sourceCoverageStatus: string | undefined;
    if (toBind.length) {
      const result = await this.monitors.activateBoundSources({
        monitorId,
        userId,
        sourceIds: toBind.slice(0, MAX_BIND_ADD),
        primarySourceIds: primaryIds,
        mode: 'merge',
        skipBaselineReset: true,
      });
      bindOk = result.ok;
      sourceCoverageStatus = result.sourceCoverageStatus;
      if (result.ok) addedFromRecommend = result.addedSourceIds?.length ?? 0;
    }

    await this.monitorModel
      .updateOne(
        { _id: new Types.ObjectId(monitorId), ...notDeletedFilter() },
        { $set: { coverageRepairAt: new Date() } },
      )
      .exec();

    // Keep weak hint when still no qualified primary
    if (!sourceCoverageStatus || sourceCoverageStatus !== 'ready') {
      await this.monitors.syncSourceCoverageHints(monitorId, sourceCoverageStatus === 'no_sources' ? 'no_sources' : 'weak');
    }

    this.logger.log(
      `event=coverage_repair_done monitorId=${monitorId} bindOk=${bindOk} added=${addedFromRecommend} suggested=${suggested} coverage=${sourceCoverageStatus ?? 'n/a'}`,
    );
    return {
      ok: true,
      bindOk,
      added: addedFromRecommend,
      suggested,
      sourceCoverageStatus: sourceCoverageStatus ?? null,
    };
  }
}
