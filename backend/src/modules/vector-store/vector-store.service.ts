import { Injectable, OnModuleInit } from '@nestjs/common';
import { LoggerService } from '../logger';
import { ConfigService } from '@nestjs/config';
import { QdrantClient } from '@qdrant/js-client-rest';
import { createHash } from 'node:crypto';
import { ensureQdrantCollections, resolveEmbeddingDimensions } from './collections.setup';
import { mongoIdToQdrantPointId, resolveMongoIdFromQdrantHit } from './qdrant-point-id.util';
import type {
  FeedItemPayload,
  MonitorPayload,
  ScoredFeedHit,
  ScoredSourceProfileHit,
  MonitorFacetPayload,
  SourceProfilePayload,
} from './vector-store.types';

@Injectable()
export class VectorStoreService implements OnModuleInit {
  private readonly logger: LoggerService;
  private client: QdrantClient | null = null;
  private feedCollection: string;
  private monitorCollection: string;
  private sourceProfileCollection: string;
  private monitorFacetCollection: string;
  private readonly embeddingDimensions: number;
  private ready = false;

  constructor(
    private readonly config: ConfigService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(VectorStoreService.name);
    this.feedCollection = this.config.get<string>('QDRANT_COLLECTION_FEED')?.trim() || 'feed_items';
    this.monitorCollection = this.config.get<string>('QDRANT_COLLECTION_MONITORS')?.trim() || 'monitors';
    this.sourceProfileCollection =
      this.config.get<string>('QDRANT_COLLECTION_SOURCE_PROFILES')?.trim() || 'source_profiles';
    this.monitorFacetCollection =
      this.config.get<string>('QDRANT_COLLECTION_MONITOR_FACETS')?.trim() || 'monitor_facets';
    this.embeddingDimensions = resolveEmbeddingDimensions(
      this.config.get<string>('FEED_EMBEDDING_DIMENSIONS'),
    );
    const url = this.config.get<string>('QDRANT_URL')?.trim();
    if (!url) {
      throw new Error('QDRANT_URL 未配置');
    }
    this.client = new QdrantClient({ url });
  }

  isEnabled(): boolean {
    return this.ready;
  }

  async onModuleInit(): Promise<void> {
    if (!this.client) {
      throw new Error('QDRANT_URL 未配置');
    }
    await ensureQdrantCollections(
      this.client,
      this.feedCollection,
      this.monitorCollection,
      this.sourceProfileCollection,
      this.embeddingDimensions,
      this.monitorFacetCollection,
    );
    this.ready = true;
    this.logger.log(
      `Qdrant collections ready: ${this.feedCollection}, ${this.monitorCollection}, ${this.sourceProfileCollection}, ${this.monitorFacetCollection}`,
    );
  }

  private requireClient(): QdrantClient {
    if (!this.client || !this.ready) {
      throw new Error('vector_store_unavailable');
    }
    return this.client;
  }

  private toQdrantPointId(mongoId: string): string {
    return mongoIdToQdrantPointId(mongoId);
  }

  /** Ensured at startup; hot path only checks dimensions to avoid getCollections RTT */
  private assertVectorSize(vector: number[]): void {
    if (vector.length !== this.embeddingDimensions) {
      throw new Error(
        `embedding_dimension_mismatch: got ${vector.length}, expected ${this.embeddingDimensions}`,
      );
    }
  }

  async upsertFeedItem(id: string, vector: number[], payload: FeedItemPayload): Promise<void> {
    const client = this.requireClient();
    this.assertVectorSize(vector);
    const pointId = this.toQdrantPointId(id);
    const fullPayload: FeedItemPayload = { ...payload, feedItemId: id };
    await client.upsert(this.feedCollection, {
      wait: true,
      points: [{ id: pointId, vector, payload: fullPayload }],
    });
  }

  async upsertFeedItemsBatch(
    entries: Array<{ id: string; vector: number[]; payload: FeedItemPayload }>,
  ): Promise<void> {
    if (!entries.length) return;
    const client = this.requireClient();
    const points = entries.map((entry) => {
      this.assertVectorSize(entry.vector);
      return {
        id: this.toQdrantPointId(entry.id),
        vector: entry.vector,
        payload: { ...entry.payload, feedItemId: entry.id } satisfies FeedItemPayload,
      };
    });
    await client.upsert(this.feedCollection, {
      wait: true,
      points,
    });
  }

  async upsertMonitor(id: string, vector: number[], payload: MonitorPayload): Promise<void> {
    const client = this.requireClient();
    this.assertVectorSize(vector);
    const pointId = this.toQdrantPointId(id);
    const fullPayload: MonitorPayload = { ...payload, monitorId: id };
    await client.upsert(this.monitorCollection, {
      wait: true,
      points: [{ id: pointId, vector, payload: fullPayload }],
    });
  }

  async replaceMonitorFacets(
    monitorId: string,
    userId: string,
    facets: Array<{ kind: 'intent' | 'event' | 'entity'; text: string }>,
    vectors: number[][],
    minCosine: number,
  ): Promise<void> {
    const client = this.requireClient();
    if (facets.length !== vectors.length) {
      throw new Error(
        `monitor_facet_vector_count_mismatch: got ${vectors.length}, expected ${facets.length}`,
      );
    }
    for (const vector of vectors) {
      this.assertVectorSize(vector);
    }
    const monitorFilter = {
      must: [{ key: 'monitorId', match: { value: monitorId } }],
    };
    if (!facets.length) {
      await client.delete(this.monitorFacetCollection, {
        wait: true,
        filter: monitorFilter,
      });
      return;
    }
    const points = facets.map((facet, index) => {
      const facetId = this.buildMonitorFacetPointId(monitorId, index);
      const payload: MonitorFacetPayload = {
        facetId,
        monitorId,
        userId,
        kind: facet.kind,
        minCosine,
        deletedAt: null,
      };
      return { id: facetId, vector: vectors[index]!, payload };
    });
    await client.upsert(this.monitorFacetCollection, {
      wait: true,
      points,
    });
    await client.delete(this.monitorFacetCollection, {
      wait: true,
      filter: {
        ...monitorFilter,
        must_not: [{ has_id: points.map((point) => point.id) }],
      },
    });
  }

  private buildMonitorFacetPointId(monitorId: string, index: number): string {
    const objectId = createHash('sha256')
      .update(`${monitorId}:${index}`)
      .digest('hex')
      .slice(0, 24);
    return this.toQdrantPointId(objectId);
  }

  async deleteMonitorFacets(monitorId: string): Promise<void> {
    if (!this.client || !this.ready) return;
    await this.client.delete(this.monitorFacetCollection, {
      wait: true,
      filter: { must: [{ key: 'monitorId', match: { value: monitorId } }] },
    });
  }

  async getMonitorFacetVectors(monitorId: string): Promise<number[][]> {
    const client = this.requireClient();
    const vectors: number[][] = [];
    let offset: string | number | null = null;
    do {
      const page = await client.scroll(this.monitorFacetCollection, {
        limit: 10,
        offset: offset ?? undefined,
        filter: { must: [{ key: 'monitorId', match: { value: monitorId } }] },
        with_vector: true,
        with_payload: false,
      });
      for (const row of page[0] ?? []) {
        if (Array.isArray(row.vector)) vectors.push(row.vector as number[]);
      }
      offset = page[1] ?? null;
    } while (offset != null && vectors.length < 6);
    return vectors.slice(0, 6);
  }

  async upsertSourceProfile(id: string, vector: number[], payload: SourceProfilePayload): Promise<void> {
    const client = this.requireClient();
    this.assertVectorSize(vector);
    const pointId = this.toQdrantPointId(id);
    const fullPayload: SourceProfilePayload = { ...payload, sourceId: id };
    await client.upsert(this.sourceProfileCollection, {
      wait: true,
      points: [{ id: pointId, vector, payload: fullPayload }],
    });
  }

  async deleteSourceProfile(id: string): Promise<void> {
    if (!this.client) return;
    try {
      const pointId = this.toQdrantPointId(id);
      await this.client.delete(this.sourceProfileCollection, { wait: true, points: [pointId] });
    } catch {
      /* ignore */
    }
  }

  async deleteMonitor(id: string): Promise<void> {
    if (!this.client) return;
    try {
      const pointId = this.toQdrantPointId(id);
      await this.client.delete(this.monitorCollection, { wait: true, points: [pointId] });
    } catch {
      /* ignore */
    }
  }

  async getMonitorVector(monitorId: string): Promise<number[] | null> {
    if (!this.client || !this.ready) return null;
    try {
      const pointId = this.toQdrantPointId(monitorId);
      const rows = await this.client.retrieve(this.monitorCollection, {
        ids: [pointId],
        with_vector: true,
      });
      const v = rows?.[0]?.vector;
      if (Array.isArray(v)) return v as number[];
      return null;
    } catch (err) {
      this.logger.warn(
        `getMonitorVector failed monitorId=${monitorId} err=${err instanceof Error ? err.message : String(err)}`,
      );
      return null;
    }
  }

  async getFeedItemVector(feedItemId: string): Promise<number[] | null> {
    if (!this.client || !this.ready) return null;
    try {
      const pointId = this.toQdrantPointId(feedItemId);
      const rows = await this.client.retrieve(this.feedCollection, {
        ids: [pointId],
        with_vector: true,
      });
      const v = rows?.[0]?.vector;
      if (Array.isArray(v)) return v as number[];
      return null;
    } catch (err) {
      this.logger.warn(
        `getFeedItemVector failed feedItemId=${feedItemId} err=${err instanceof Error ? err.message : String(err)}`,
      );
      return null;
    }
  }

  /** Batch fetch feed vectors (cold start neighbor fold, etc.); omit missing ids from map */
  async getFeedItemVectors(feedItemIds: string[]): Promise<Map<string, number[]>> {
    const out = new Map<string, number[]>();
    if (!this.client || !this.ready || feedItemIds.length === 0) return out;

    const unique = [...new Set(feedItemIds.map((id) => String(id ?? '').trim()).filter(Boolean))];
    const batchSize = 64;
    for (let i = 0; i < unique.length; i += batchSize) {
      const chunk = unique.slice(i, i + batchSize);
      const idByPoint = new Map<string | number, string>();
      const pointIds: Array<string | number> = [];
      for (const id of chunk) {
        const pid = this.toQdrantPointId(id);
        idByPoint.set(pid, id);
        pointIds.push(pid);
      }
      try {
        const rows = await this.client.retrieve(this.feedCollection, {
          ids: pointIds,
          with_vector: true,
        });
        for (const row of rows ?? []) {
          const mongoId = idByPoint.get(row.id as string | number);
          const v = row.vector;
          if (mongoId && Array.isArray(v)) out.set(mongoId, v as number[]);
        }
      } catch (err) {
        this.logger.warn(
          `getFeedItemVectors failed size=${chunk.length} err=${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
    return out;
  }

  /** Batch fetch monitor vectors (item_ready hot path); omit missing ids */
  async getMonitorVectors(monitorIds: string[]): Promise<Map<string, number[]>> {
    const out = new Map<string, number[]>();
    if (!this.client || !this.ready || monitorIds.length === 0) return out;

    const unique = [...new Set(monitorIds.map((id) => String(id ?? '').trim()).filter(Boolean))];
    const batchSize = 64;
    for (let i = 0; i < unique.length; i += batchSize) {
      const chunk = unique.slice(i, i + batchSize);
      const idByPoint = new Map<string | number, string>();
      const pointIds: Array<string | number> = [];
      for (const id of chunk) {
        const pid = this.toQdrantPointId(id);
        idByPoint.set(pid, id);
        pointIds.push(pid);
      }
      try {
        const rows = await this.client.retrieve(this.monitorCollection, {
          ids: pointIds,
          with_vector: true,
        });
        for (const row of rows ?? []) {
          const mongoId = idByPoint.get(row.id as string | number);
          const v = row.vector;
          if (mongoId && Array.isArray(v)) out.set(mongoId, v as number[]);
        }
      } catch (err) {
        this.logger.warn(
          `getMonitorVectors failed size=${chunk.length} err=${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
    return out;
  }

  /**
   * Batch-check whether feed points exist in Qdrant (no vector fetch; cold start vector readiness counts).
   */
  async findExistingFeedItemIds(feedItemIds: string[]): Promise<Set<string>> {
    const out = new Set<string>();
    if (!this.client || !this.ready || feedItemIds.length === 0) return out;

    const unique = [...new Set(feedItemIds.map((id) => String(id ?? '').trim()).filter(Boolean))];
    const batchSize = 64;
    for (let i = 0; i < unique.length; i += batchSize) {
      const chunk = unique.slice(i, i + batchSize);
      const idByPoint = new Map<string | number, string>();
      const pointIds: Array<string | number> = [];
      for (const id of chunk) {
        const pid = this.toQdrantPointId(id);
        idByPoint.set(pid, id);
        pointIds.push(pid);
      }
      try {
        const rows = await this.client.retrieve(this.feedCollection, {
          ids: pointIds,
          with_payload: false,
          with_vector: false,
        });
        for (const row of rows ?? []) {
          const mongoId = idByPoint.get(row.id as string | number);
          if (mongoId) out.add(mongoId);
        }
      } catch (err) {
        this.logger.warn(
          `findExistingFeedItemIds failed size=${chunk.length} err=${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
    return out;
  }

  async searchSourceProfilesByVector(
    vector: number[],
    limit: number,
    scoreThreshold: number,
  ): Promise<ScoredSourceProfileHit[]> {
    const client = this.requireClient();
    const res = await client.search(this.sourceProfileCollection, {
      vector,
      limit: Math.min(Math.max(limit, 1), 1000),
      score_threshold: scoreThreshold,
      filter: {
        must: [
          { key: 'enabled', match: { value: true } },
          { is_null: { key: 'deletedAt' } },
        ],
      },
      with_payload: true,
    });
    return (res ?? []).map((p) => {
      const payload = p.payload as SourceProfilePayload;
      return {
        sourceId: resolveMongoIdFromQdrantHit(p.id, payload?.sourceId),
        score: p.score ?? 0,
        payload,
      };
    });
  }

  /**
   * Monitor vector → related items in a time window (create/on-demand source discovery only; not hot path).
   * Payload includes sourceId/clusterId for upstream source aggregation.
   */
  async searchFeedItemsByMonitorVectorGlobal(
    monitorVector: number[],
    periodStartMs: number,
    periodEndMs: number,
    limit: number,
    scoreThreshold: number,
  ): Promise<ScoredFeedHit[]> {
    return this.searchFeedItemsByMonitorVector({
      monitorVector,
      periodStartMs,
      periodEndMs,
      limit,
      scoreThreshold,
    });
  }

  /**
   * Monitor vector → bound sources + related Top-N in window (bootstrap evidence pool; not hot path).
   */
  async searchFeedItemsByMonitorVectorBound(
    monitorVector: number[],
    periodStartMs: number,
    periodEndMs: number,
    sourceIds: string[],
    limit: number,
    scoreThreshold: number,
  ): Promise<ScoredFeedHit[]> {
    const ids = [
      ...new Set(
        (sourceIds ?? [])
          .map((id) => String(id ?? '').trim())
          .filter((id) => id.length > 0),
      ),
    ];
    if (ids.length === 0) return [];
    return this.searchFeedItemsByMonitorVector({
      monitorVector,
      periodStartMs,
      periodEndMs,
      limit,
      scoreThreshold,
      sourceIds: ids,
    });
  }

  private async searchFeedItemsByMonitorVector(params: {
    monitorVector: number[];
    periodStartMs: number;
    periodEndMs: number;
    limit: number;
    scoreThreshold: number;
    sourceIds?: string[];
  }): Promise<ScoredFeedHit[]> {
    const client = this.requireClient();
    const must: Array<Record<string, unknown>> = [
      {
        key: 'publishedAt',
        range: { gte: params.periodStartMs, lte: params.periodEndMs },
      },
    ];
    if (params.sourceIds && params.sourceIds.length > 0) {
      must.push({
        key: 'sourceId',
        match: { any: params.sourceIds },
      });
    }
    const res = await client.search(this.feedCollection, {
      vector: params.monitorVector,
      limit: Math.min(Math.max(params.limit, 1), 5000),
      score_threshold: params.scoreThreshold,
      filter: { must },
      with_payload: true,
    });
    return (res ?? []).map((p) => {
      const payload = p.payload as FeedItemPayload;
      return {
        feedItemId: resolveMongoIdFromQdrantHit(p.id, payload?.feedItemId),
        score: p.score ?? 0,
        payload,
      };
    });
  }
}
