import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Source, SourceDocument } from './schemas/source.schema';
import { isValidHttpUrl } from './url-check.util';
import { suggestUnreachableError, UrlFetchService } from './url-fetch.service';
import { buildFingerprint } from './fingerprint.util';
import { SOURCE_KIND, type SourceKind } from './source-kind';
import { SOCIAL_PLATFORM, parseSocialPlatform, socialProfileUrl, type SocialPlatform } from './social-platform';
import { SocialXResolverService } from './social-x-resolver.service';
import { SocialTruthResolverService } from './social-truth-resolver.service';
import { SocialSourceProfileEnrichmentService } from './social-source-profile-enrichment.service';
import type { CreateSourceDto } from './dto/create-source.dto';
import type { UpdateSourceDto } from './dto/update-source.dto';
import type { SourceWebMode } from './source-web';
import type { ListAdminSourcesQueryDto } from '../admin/dto/list-admin-sources.query.dto';
import {
  SOURCE_AVATAR_MAX_BYTES,
  avatarMimeForExt,
  buildSourceAvatarKey,
  isValidSourceAvatarKey,
  sniffAvatarExt,
} from './source-avatar.util';
import { OBJECT_STORAGE, type ObjectStorage } from '../object-storage/object-storage.types';
import { LoggerService } from '../logger/logger.service';
import {
  SOURCES_JSON_FORMAT,
  SOURCES_JSON_VERSION,
  assertSocialImportMatchesExisting,
  importRowFingerprintCandidates,
  importRowToCreateDto,
  importRowToUpdateDto,
  parseSocialImportFields,
  sourceRowToImportExport,
  isObjectId24,
  normalizeImportSourcesArray,
} from './sources-json-io.util';
import {
  buildSourceProfileText,
  defaultSourceProfileSummary,
  normalizeSourceProfile,
  type SourceProfilePayload,
} from './source-profile';
import {
  serializeSource,
  type AdminSourceView,
} from './source-serialize.util';
import { FeedSimEmbeddingService } from '../feed-items/feed-sim-embedding.service';
import { FeedIngestService } from '../feed-items/feed-ingest.service';
import { EMBEDDING_TEXT_TYPE } from '../feed-items/feed-embedding.types';
import { MonitorsService } from '../monitors/monitors.service';
import { JobSchedulerService } from '../job-center/job-scheduler.service';
import { VectorStoreService } from '../vector-store/vector-store.service';
import type { SourceProfilePayload as SourceProfileVectorPayload } from '../vector-store/vector-store.types';
import {
  discoverRssFeedUrlsFromHtml,
  isBareHostUrl,
  isJunkSuggestTargetUrl,
  looksLikeSitemapUrl,
  parseXScreenNameFromUrlOrHandle,
} from './source-rss-discover.util';
import { isAggregatorFeedUrl } from './source-aggregator.util';
import {
  compactHtmlForWebListLlm,
  normalizeWebListSelectors,
  scoreWebListExtraction,
  webListSelectorSystemPrompt,
  webListSelectorUserPrompt,
  type WebListSelectors,
} from './web-list-accept.util';
import { extractWebSourceItems } from '../feed-items/web-source-extract.util';
import { LlmRouterService } from '../llm/llm-router.service';

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function notDeletedFilter(): Record<string, unknown> {
  return { $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }] };
}

/** Audit actor when Heng/expand writes to source pool (not a real user). */
export const SYSTEM_EXPAND_ACTOR = 'system:source-expand';

@Injectable()
export class SourcesService {
  private readonly logger: LoggerService;

  constructor(
    @InjectModel(Source.name) private readonly sourceModel: Model<SourceDocument>,
    private readonly socialXResolver: SocialXResolverService,
    private readonly socialTruthResolver: SocialTruthResolverService,
    private readonly socialProfileEnrichment: SocialSourceProfileEnrichmentService,
    private readonly embeddings: FeedSimEmbeddingService,
    private readonly vectorStore: VectorStoreService,
    private readonly monitors: MonitorsService,
    private readonly scheduler: JobSchedulerService,
    private readonly feedIngest: FeedIngestService,
    private readonly llmRouter: LlmRouterService,
    private readonly urlFetch: UrlFetchService,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger('SourcesService');
  }

  private async cascadeDetachFromMonitors(sourceIds: string[]): Promise<void> {
    if (!sourceIds.length) return;
    try {
      const { monitorsAffected } = await this.monitors.detachSourcesFromMonitors(sourceIds);
      if (monitorsAffected > 0) {
        this.logger.log(
          `source_delete_cascade sourceCount=${sourceIds.length} monitorsAffected=${monitorsAffected}`,
        );
      }
    } catch (err) {
      this.logger.warn({
        message: 'source_delete_cascade_failed',
        sourceIds,
        err: err instanceof Error ? err.message : String(err),
      });
    }
  }

  /** avatarKey → public URL (null when R2 unset, avoids broken links). */
  private readonly resolveAvatarUrl = (key: string | null): string | null =>
    key && this.storage.isEnabled() ? this.storage.publicUrl(key) : null;

  private serialize(doc: Record<string, unknown>): AdminSourceView {
    return serializeSource(doc, this.resolveAvatarUrl);
  }

  async resolveSocialUser(platform: string, screenName: string) {
    const parsed = parseSocialPlatform(platform);
    const resolved =
      parsed === SOCIAL_PLATFORM.X
        ? await this.socialXResolver.resolveByScreenName(screenName)
        : parsed === SOCIAL_PLATFORM.TRUTHSOCIAL
          ? await this.socialTruthResolver.resolveByScreenName(screenName)
          : null;
    if (!resolved) throw new BadRequestException('unsupported_social_platform');

    const [suggestedSourceProfile, avatarKey] = await Promise.all([
      this.socialProfileEnrichment.suggestProfile({
        platform: resolved.platform,
        displayName: resolved.displayName,
        screenName: resolved.screenName,
        bio: resolved.bio,
      }),
      resolved.avatarUrl ? this.rehostExternalAvatar(resolved.avatarUrl) : Promise.resolve(null),
    ]);

    return {
      ...resolved,
      avatarKey,
      avatarUrl: avatarKey ? this.storage.publicUrl(avatarKey) : resolved.avatarUrl,
      suggestedSourceProfile,
    };
  }

  private logUrlReachFail(meta: {
    purpose: string;
    rawUrl: string;
    reach: Awaited<ReturnType<UrlFetchService['checkReachable']>>;
  }) {
    const { purpose, rawUrl, reach } = meta;
    this.logger.warn({
      message: `URL 探测失败: ${purpose}`,
      purpose,
      rawUrl,
      reach,
    });
  }

  private adminListFilter(
    query: Pick<
      ListAdminSourcesQueryDto,
      'includeDisabled' | 'search' | 'kind' | 'enabled' | 'socialPlatform'
    >,
  ): Record<string, unknown> {
    const includeDisabled = query.includeDisabled !== false;
    const clauses: Record<string, unknown>[] = [notDeletedFilter()];

    if (query.enabled === true) {
      clauses.push({ enabled: true });
    } else if (query.enabled === false) {
      clauses.push({ enabled: false });
    } else if (!includeDisabled) {
      clauses.push({ enabled: true });
    }

    if (query.kind) {
      clauses.push({ kind: query.kind });
    }

    if (query.socialPlatform) {
      clauses.push({ 'social.platform': query.socialPlatform });
    }

    const q = query.search?.trim();
    if (q) {
      const re = { $regex: escapeRegex(q), $options: 'i' };
      // Wrap in $and: bare filter.$or overwrites notDeletedFilter $or and surfaces soft-delete tombstones
      clauses.push({
        $or: [
          { displayName: re },
          { note: re },
          { 'rss.feedUrl': re },
          { fingerprint: re },
          { 'sourceProfile.summary': re },
          { 'sourceProfile.tags': re },
        ],
      });
    }

    return clauses.length === 1 ? clauses[0]! : { $and: clauses };
  }

  private adminListSort(sortBy: ListAdminSourcesQueryDto['sortBy'], sortOrder: ListAdminSourcesQueryDto['sortOrder']) {
    const dir = sortOrder === 'desc' ? -1 : 1;
    if (sortBy === 'updatedAt') return { sortOrder: 1, updatedAt: dir, displayName: 1 } as const;
    if (sortBy === 'createdAt') return { sortOrder: 1, createdAt: dir, displayName: 1 } as const;
    return { sortOrder: 1, displayName: dir, createdAt: -1 } as const;
  }

  async adminList(query: ListAdminSourcesQueryDto): Promise<{
    items: AdminSourceView[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const includeDisabled = query.includeDisabled !== false;
    const filter = this.adminListFilter({
      includeDisabled,
      search: query.search,
      kind: query.kind,
      enabled: query.enabled,
      socialPlatform: query.socialPlatform,
    });
    const sort = this.adminListSort(query.sortBy, query.sortOrder);

    const [total, items] = await Promise.all([
      this.sourceModel.countDocuments(filter).exec(),
      this.sourceModel
        .find(filter)
        .sort(sort)
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean()
        .exec(),
    ]);

    return {
      items: items.map((d) => this.serialize(d as Record<string, unknown>)),
      total,
      page,
      pageSize,
    };
  }

  /** Full source list for JSON export and similar. */
  private async adminListAllSerialized(includeDisabled: boolean): Promise<AdminSourceView[]> {
    const filter = this.adminListFilter({ includeDisabled });
    const items = await this.sourceModel.find(filter).sort({ sortOrder: 1, displayName: 1 }).lean().exec();
    return items.map((d) => this.serialize(d as Record<string, unknown>));
  }

  async adminGetOne(sourceId: string): Promise<AdminSourceView> {
    const doc = await this.sourceModel.findOne({ _id: sourceId, ...notDeletedFilter() }).lean().exec();
    if (!doc) throw new NotFoundException('source_not_found');
    return this.serialize(doc as Record<string, unknown>);
  }

  async adminCreate(
    adminUserId: string,
    dto: CreateSourceDto & { enabled?: boolean; sortOrder?: number; pollIntervalSec?: number | null },
  ) {
    const row = await this.buildPayloadFromCreateDto(adminUserId, dto);
    const sortOrder = dto.sortOrder ?? 0;
    const pollIntervalSec =
      dto.pollIntervalSec != null && Number.isFinite(dto.pollIntervalSec) ? dto.pollIntervalSec : null;
    try {
      const doc = await this.sourceModel.create({
        ...row,
        enabled: dto.enabled ?? true,
        sortOrder,
        pollIntervalSec,
        deletedAt: null,
      });
      await this.upsertSourceProfileVector(doc.toObject() as unknown as Record<string, unknown>);
      return this.serialize(doc.toObject() as unknown as Record<string, unknown>);
    } catch (e: unknown) {
      if (e && typeof e === 'object' && 'code' in e && (e as { code: number }).code === 11000) {
        throw new ConflictException('source_duplicate');
      }
      throw e;
    }
  }

  async adminUpdateAny(adminUserId: string, sourceId: string, dto: UpdateSourceDto) {
    const existing = await this.sourceModel.findOne({ _id: sourceId, ...notDeletedFilter() }).exec();
    if (!existing) throw new NotFoundException('source_not_found');
    return this.applyUpdate(adminUserId, existing, dto);
  }

  async adminSoftDelete(sourceId: string) {
    const existing = await this.sourceModel.findOne({ _id: sourceId, ...notDeletedFilter() }).lean().exec();
    if (!existing) throw new NotFoundException('source_not_found');
    const res = await this.sourceModel
      .updateOne({ _id: sourceId, ...notDeletedFilter() }, { $set: { deletedAt: new Date(), enabled: false } })
      .exec();
    if (res.matchedCount === 0) throw new NotFoundException('source_not_found');
    await this.vectorStore.deleteSourceProfile(sourceId);
    await this.cascadeDetachFromMonitors([sourceId]);
    return { ok: true };
  }

  async adminBatchSoftDelete(ids: string[]): Promise<{ deleted: number }> {
    const docs = await this.sourceModel.find({ _id: { $in: ids }, ...notDeletedFilter() }).lean().exec();
    if (!docs.length) throw new NotFoundException('sources_not_found');
    const allowedIds = docs.map((d) => String(d._id));
    const res = await this.sourceModel
      .updateMany({ _id: { $in: allowedIds }, ...notDeletedFilter() }, { $set: { deletedAt: new Date(), enabled: false } })
      .exec();
    await Promise.all(allowedIds.map((id) => this.vectorStore.deleteSourceProfile(id)));
    await this.cascadeDetachFromMonitors(allowedIds);
    return { deleted: res.modifiedCount ?? 0 };
  }

  async adminBatchUpdateEnabled(ids: string[], enabled: boolean): Promise<{ updated: number }> {
    const oids = ids.filter((id) => Types.ObjectId.isValid(id)).map((id) => new Types.ObjectId(id));
    if (!oids.length) throw new BadRequestException('invalid_source_ids');
    const res = await this.sourceModel
      .updateMany({ _id: { $in: oids }, ...notDeletedFilter() }, { $set: { enabled } })
      .exec();
    return { updated: res.modifiedCount ?? 0 };
  }

  /**
   * Ops: batch-rebuild source_profiles embeddings by _id cursor (monitor semantic source pick).
   * Embedding text from buildSourceProfileText (name/kind/profile/social bio), not item body.
   */
  async adminReindexSourceProfilesBatch(body: {
    afterId?: string;
    batchLimit?: number;
    enabledOnly?: boolean;
  }): Promise<{
    processed: number;
    skipped: number;
    failed: number;
    nextAfterId: string | null;
    hasMore: boolean;
  }> {
    if (!this.embeddings.isEnabled() || !this.vectorStore.isEnabled()) {
      throw new ServiceUnavailableException('source_profile_reindex_unavailable');
    }

    const batchLimit = Math.min(100, Math.max(1, Math.floor(body.batchLimit ?? 40)));
    const enabledOnly = body.enabledOnly !== false;
    const filter: Record<string, unknown> = { ...notDeletedFilter() };
    if (enabledOnly) filter.enabled = true;
    if (body.afterId && Types.ObjectId.isValid(body.afterId)) {
      filter._id = { $gt: new Types.ObjectId(body.afterId) };
    }

    const docs = await this.sourceModel
      .find(filter)
      .sort({ _id: 1 })
      .limit(batchLimit)
      .lean()
      .exec();

    type Prepared = {
      id: string;
      text: string;
      doc: Record<string, unknown>;
      profile: SourceProfilePayload;
    };
    const prepared: Prepared[] = [];
    let skipped = 0;
    for (const raw of docs) {
      const doc = raw as Record<string, unknown>;
      const id = String(doc._id ?? '');
      if (!Types.ObjectId.isValid(id)) {
        skipped += 1;
        continue;
      }
      const profile = normalizeSourceProfile(doc.sourceProfile as SourceProfilePayload | null | undefined, {
        updatedAt: (doc.sourceProfile as SourceProfilePayload | undefined)?.updatedAt ?? null,
      });
      const social = doc.social as
        | { platform?: string; screenName?: string; bio?: string }
        | null
        | undefined;
      const text = buildSourceProfileText({
        displayName: String(doc.displayName ?? ''),
        kind: String(doc.kind ?? ''),
        profile,
        social,
      });
      if (!text.trim()) {
        skipped += 1;
        continue;
      }
      prepared.push({ id, text, doc, profile });
    }

    let processed = 0;
    let failed = 0;
    if (prepared.length) {
      let vectors: number[][];
      try {
        vectors = await this.embeddings.embedBatch(
          prepared.map((p) => p.text),
          { textType: EMBEDDING_TEXT_TYPE.Document },
        );
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        this.logger.warn({ message: '信源画像批量 embedding 失败', error: msg, batch: prepared.length });
        const lastId = docs.length ? String((docs[docs.length - 1] as { _id?: unknown })._id ?? '') : '';
        return {
          processed: 0,
          skipped,
          failed: prepared.length,
          nextAfterId: Types.ObjectId.isValid(lastId) ? lastId : null,
          hasMore: docs.length >= batchLimit,
        };
      }

      for (let i = 0; i < prepared.length; i++) {
        const row = prepared[i]!;
        const vector = vectors[i];
        if (!vector?.length) {
          failed += 1;
          continue;
        }
        try {
          const payload: SourceProfileVectorPayload = {
            sourceId: row.id,
            kind: String(row.doc.kind ?? ''),
            displayName: String(row.doc.displayName ?? ''),
            sourceRole: row.profile.sourceRole,
            tags: row.profile.tags,
            geoMarkets: row.profile.geoMarkets,
            verticals: row.profile.verticals,
            industries: row.profile.industries,
            languages: row.profile.languages,
            contentTypes: row.profile.contentTypes,
            updateCadence: row.profile.updateCadence,
            audience: row.profile.audience,
            enabled: row.doc.enabled !== false,
            deletedAt:
              row.doc.deletedAt instanceof Date ? row.doc.deletedAt.toISOString() : null,
          };
          await this.vectorStore.upsertSourceProfile(row.id, vector, payload);
          processed += 1;
        } catch (e) {
          failed += 1;
          const msg = e instanceof Error ? e.message : String(e);
          this.logger.warn({
            message: '信源画像向量写入失败',
            sourceId: row.id,
            error: msg,
          });
        }
      }
    }

    const lastRaw = docs[docs.length - 1] as { _id?: unknown } | undefined;
    const lastId = lastRaw?._id != null ? String(lastRaw._id) : '';
    const nextAfterId = Types.ObjectId.isValid(lastId) ? lastId : null;
    return {
      processed,
      skipped,
      failed,
      nextAfterId,
      hasMore: docs.length >= batchLimit,
    };
  }

  async adminExportJson(): Promise<{
    format: typeof SOURCES_JSON_FORMAT;
    version: typeof SOURCES_JSON_VERSION;
    exportedAt: string;
    sources: ReturnType<typeof sourceRowToImportExport>[];
  }> {
    const list = await this.adminListAllSerialized(true);
    return {
      format: SOURCES_JSON_FORMAT,
      version: SOURCES_JSON_VERSION,
      exportedAt: new Date().toISOString(),
      sources: list.map((row) => sourceRowToImportExport(row as unknown as Record<string, unknown>)),
    };
  }

  async adminImportJson(
    adminUserId: string,
    body: unknown,
  ): Promise<{
    created: number;
    updated: number;
    skippedDuplicate: number;
    failed: { index: number; reason: string }[];
  }> {
    let rows: unknown[];
    try {
      rows = normalizeImportSourcesArray(body);
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      if (msg === 'too_many_sources') throw new BadRequestException('import_too_many_sources');
      throw new BadRequestException('import_invalid_json');
    }

    const failed: { index: number; reason: string }[] = [];
    let created = 0;
    let updated = 0;
    let skippedDuplicate = 0;
    const CONC = 6;

    const processOne = async (index: number, row: unknown) => {
      try {
        if (!row || typeof row !== 'object' || Array.isArray(row)) {
          throw new Error('invalid_row');
        }
        const r = row as Record<string, unknown>;
        const idRaw = typeof r.id === 'string' ? r.id.trim() : '';
        let targetId: string | null = null;
        let existingKind: SourceKind | null = null;
        let existingSocial: { platform?: string; userId?: string } | null = null;

        const adoptExisting = (ex: { _id: unknown; kind?: unknown; social?: unknown }) => {
          targetId = String(ex._id);
          existingKind = ex.kind as SourceKind;
          if (existingKind === SOURCE_KIND.SOCIAL && ex.social && typeof ex.social === 'object') {
            existingSocial = ex.social as { platform?: string; userId?: string };
          }
        };

        // Tier 1: ObjectId (same-env re-import)
        if (idRaw && isObjectId24(idRaw)) {
          const ex = await this.sourceModel.findOne({ _id: idRaw, ...notDeletedFilter() }).lean().exec();
          if (ex) adoptExisting(ex);
        }

        // Tier 2: fingerprint (cross-env overlay, _id unchanged)
        if (!targetId) {
          const candidates = importRowFingerprintCandidates(r);
          if (candidates.length) {
            const ex = await this.sourceModel
              .findOne({ fingerprint: { $in: candidates }, ...notDeletedFilter() })
              .lean()
              .exec();
            if (ex) adoptExisting(ex);
          }
        }

        if (targetId && existingKind) {
          if (existingKind === SOURCE_KIND.SOCIAL && r.social !== undefined) {
            assertSocialImportMatchesExisting(parseSocialImportFields(r.social), existingSocial ?? {});
          }
          await this.adminUpdateAny(adminUserId, targetId, importRowToUpdateDto(existingKind, r));
          updated += 1;
          return;
        }

        // Tier 3: create new
        const dto = importRowToCreateDto(r);
        try {
          await this.adminCreate(adminUserId, dto);
          created += 1;
        } catch (e: unknown) {
          if (e instanceof ConflictException) {
            skippedDuplicate += 1;
            return;
          }
          throw e;
        }
      } catch (e: unknown) {
        if (e instanceof BadRequestException) {
          failed.push({ index, reason: String(e.message) });
          return;
        }
        failed.push({ index, reason: e instanceof Error ? e.message : 'unknown_error' });
      }
    };

    for (let i = 0; i < rows.length; i += CONC) {
      const slice = rows.slice(i, i + CONC);
      await Promise.all(slice.map((row, j) => processOne(i + j, row)));
    }

    return { created, updated, skippedDuplicate, failed };
  }

  /**
   * Heng external source discovery: after probe acceptance, enable and enter global pool (no manual review).
   * expandOrigin kept permanently for audit (which monitor selected).
   * Supports RSS (in-page discovery), HTML notice lists (LLM selectors), sitemap web, X accounts.
   * Rejects Google News and other aggregator search RSS.
   */
  async createSuggested(input: {
    url?: string;
    xScreenName?: string;
    displayName: string;
    note?: string;
    monitorId: string;
    sessionId?: string;
  }): Promise<{
    ok: boolean;
    sourceId?: string;
    kind?: string;
    duplicate?: boolean;
    verified?: boolean;
    itemCount?: number;
    error?: string;
  }> {
    const displayName = input.displayName.trim().slice(0, 120);
    const note = String(input.note ?? '').trim().slice(0, 400);
    const expandOrigin = {
      monitorId: input.monitorId,
      expandJobId: input.sessionId?.trim()
        ? `heng-suggest:${input.monitorId}:${input.sessionId.trim().slice(0, 24)}`
        : `heng-suggest:${input.monitorId}`,
      requestedAt: new Date(),
    };

    const xFromHandle = input.xScreenName?.trim()
      ? parseXScreenNameFromUrlOrHandle(input.xScreenName)
      : null;
    const xFromUrl = input.url?.trim() ? parseXScreenNameFromUrlOrHandle(input.url) : null;
    const screenName = xFromHandle || xFromUrl;
    if (screenName) {
      return this.createSuggestedSocialX({
        screenName,
        displayName: displayName || screenName,
        note,
        expandOrigin,
      });
    }

    const url = String(input.url ?? '').trim();
    if (!url || !isValidHttpUrl(url)) return { ok: false, error: 'invalid_url' };
    if (isAggregatorFeedUrl(url)) return { ok: false, error: 'rejected_aggregator' };

    if (looksLikeSitemapUrl(url)) {
      return this.createSuggestedWebSitemap({
        url,
        displayName: displayName || url,
        note,
        expandOrigin,
      });
    }

    return this.createSuggestedRssOrDiscover({
      url,
      displayName: displayName || url,
      note,
      expandOrigin,
    });
  }

  private async findExistingByFingerprint(
    fingerprint: string,
  ): Promise<{ id: string; enabled: boolean } | null> {
    const existing = await this.sourceModel
      .findOne({ fingerprint, ...notDeletedFilter() })
      .select({ _id: 1, enabled: 1 })
      .lean()
      .exec();
    if (!existing) return null;
    return { id: String(existing._id), enabled: existing.enabled !== false };
  }

  /**
   * Heng suggest dedupe: reuse live rows; soft-delete is tombstone, no re-create (avoid fingerprint spam).
   */
  private async findSuggestFingerprintState(
    fingerprint: string,
  ): Promise<
    | { status: 'alive'; id: string; enabled: boolean }
    | { status: 'tombstone'; id: string }
    | { status: 'none' }
  > {
    const existing = await this.sourceModel
      .findOne({ fingerprint })
      .select({ _id: 1, enabled: 1, deletedAt: 1 })
      .lean()
      .exec();
    if (!existing) return { status: 'none' };
    if (existing.deletedAt != null) {
      return { status: 'tombstone', id: String(existing._id) };
    }
    return {
      status: 'alive',
      id: String(existing._id),
      enabled: existing.enabled !== false,
    };
  }

  /** Acceptance failed: hard delete, no soft-delete tombstone. */
  private async hardDeleteSuggested(sourceId: string): Promise<void> {
    await this.sourceModel.deleteOne({ _id: sourceId }).exec();
    await this.vectorStore.deleteSourceProfile(sourceId).catch(() => undefined);
  }

  private async createSuggestedSocialX(input: {
    screenName: string;
    displayName: string;
    note: string;
    expandOrigin: { monitorId: string; expandJobId: string; requestedAt: Date };
  }): Promise<{
    ok: boolean;
    sourceId?: string;
    kind?: string;
    duplicate?: boolean;
    verified?: boolean;
    itemCount?: number;
    error?: string;
  }> {
    try {
      const resolved = await this.socialXResolver.resolveByScreenName(input.screenName);
      const fingerprint = buildFingerprint(SOURCE_KIND.SOCIAL, {
        socialPlatform: SOCIAL_PLATFORM.X,
        socialUserId: resolved.userId,
      });
      const existing = await this.findSuggestFingerprintState(fingerprint);
      if (existing.status === 'tombstone') {
        return { ok: false, duplicate: true, error: 'previously_rejected' };
      }
      if (existing.status === 'alive') {
        if (!existing.enabled) {
          await this.sourceModel
            .updateOne(
              { _id: existing.id },
              {
                $set: {
                  enabled: true,
                  expandOrigin: input.expandOrigin,
                },
              },
            )
            .exec();
        }
        await this.scheduler
          .enqueue({
            type: 'crawl_social',
            trigger: 'api',
            payload: {
              sourceId: existing.id,
              platform: SOCIAL_PLATFORM.X,
              screenName: resolved.screenName,
              userId: resolved.userId,
            },
          })
          .catch(() => undefined);
        return {
          ok: true,
          sourceId: existing.id,
          kind: SOURCE_KIND.SOCIAL,
          duplicate: true,
          verified: true,
          itemCount: 0,
        };
      }

      const dto = importRowToCreateDto({
        kind: SOURCE_KIND.SOCIAL,
        displayName: input.displayName || resolved.displayName,
        enabled: true,
        note: input.note,
        social: {
          platform: SOCIAL_PLATFORM.X,
          userId: resolved.userId,
          screenName: resolved.screenName,
          profileUrl: resolved.profileUrl,
          bio: resolved.bio,
        },
      });
      const payload = await this.buildPayloadFromCreateDto(SYSTEM_EXPAND_ACTOR, dto);
      const doc = await this.sourceModel.create({
        ...payload,
        enabled: true,
        expandOrigin: input.expandOrigin,
        deletedAt: null,
      });
      const sourceId = String(doc._id);
      await this.upsertSourceProfileVector(doc.toObject() as unknown as Record<string, unknown>);
      await this.scheduler
        .enqueue({
          type: 'crawl_social',
          trigger: 'api',
          payload: {
            sourceId,
            platform: SOCIAL_PLATFORM.X,
            screenName: resolved.screenName,
            userId: resolved.userId,
          },
        })
        .catch(() => undefined);
      return {
        ok: true,
        sourceId,
        kind: SOURCE_KIND.SOCIAL,
        verified: true,
        itemCount: 0,
      };
    } catch (e) {
      if (e instanceof ConflictException) {
        return { ok: false, duplicate: true, error: 'duplicate' };
      }
      const msg = e instanceof Error ? e.message : String(e);
      return { ok: false, error: msg.slice(0, 200) || 'social_resolve_failed' };
    }
  }

  private async createSuggestedWebSitemap(input: {
    url: string;
    displayName: string;
    note: string;
    expandOrigin: { monitorId: string; expandJobId: string; requestedAt: Date };
  }): Promise<{
    ok: boolean;
    sourceId?: string;
    kind?: string;
    duplicate?: boolean;
    verified?: boolean;
    itemCount?: number;
    error?: string;
  }> {
    const reach = await this.urlFetch.checkReachable(input.url, 'get_only');
    if (!reach.ok || !reach.normalized) {
      this.logUrlReachFail({ purpose: 'suggest:sitemap', rawUrl: input.url, reach });
      return { ok: false, error: suggestUnreachableError(reach) };
    }
    if (isJunkSuggestTargetUrl(reach.normalized)) {
      return { ok: false, error: 'rejected_junk_url' };
    }
    const fingerprint = buildFingerprint(SOURCE_KIND.WEB, { webUrl: reach.normalized });
    const existing = await this.findSuggestFingerprintState(fingerprint);
    if (existing.status === 'tombstone') {
      return { ok: false, duplicate: true, error: 'previously_rejected' };
    }
    if (existing.status === 'alive') {
      return {
        ok: true,
        sourceId: existing.id,
        kind: SOURCE_KIND.WEB,
        duplicate: true,
        verified: existing.enabled,
        itemCount: 0,
      };
    }

    let sourceId = '';
    try {
      const dto = importRowToCreateDto({
        kind: SOURCE_KIND.WEB,
        displayName: input.displayName,
        enabled: true,
        note: input.note,
        web: { url: reach.normalized, mode: 'sitemap' },
      });
      const payload = await this.buildPayloadFromCreateDto(SYSTEM_EXPAND_ACTOR, dto);
      const doc = await this.sourceModel.create({
        ...payload,
        enabled: true,
        expandOrigin: input.expandOrigin,
        deletedAt: null,
      });
      sourceId = String(doc._id);
      await this.upsertSourceProfileVector(doc.toObject() as unknown as Record<string, unknown>);
      const itemCount = await this.feedIngest.ingestOneWebSource(
        new Types.ObjectId(sourceId),
        {
          url: reach.normalized,
          mode: 'sitemap',
        },
        { notificationMode: 'historical_backfill' },
      );
      if (itemCount <= 0) {
        await this.hardDeleteSuggested(sourceId);
        return { ok: false, error: 'no_items_in_sitemap' };
      }
      return {
        ok: true,
        sourceId,
        kind: SOURCE_KIND.WEB,
        verified: true,
        itemCount,
      };
    } catch (e) {
      if (sourceId) await this.hardDeleteSuggested(sourceId).catch(() => undefined);
      if (e instanceof ConflictException) {
        return { ok: false, duplicate: true, error: 'duplicate' };
      }
      return { ok: false, error: e instanceof Error ? e.message.slice(0, 200) : 'create_failed' };
    }
  }

  private async createSuggestedRssOrDiscover(input: {
    url: string;
    displayName: string;
    note: string;
    expandOrigin: { monitorId: string; expandJobId: string; requestedAt: Date };
  }): Promise<{
    ok: boolean;
    sourceId?: string;
    kind?: string;
    duplicate?: boolean;
    verified?: boolean;
    itemCount?: number;
    error?: string;
  }> {
    const reach = await this.urlFetch.checkReachable(input.url, 'get_only');
    if (!reach.ok || !reach.normalized) {
      this.logUrlReachFail({ purpose: 'suggest:rss_or_discover', rawUrl: input.url, reach });
      return { ok: false, error: suggestUnreachableError(reach) };
    }
    if (isJunkSuggestTargetUrl(reach.normalized)) {
      return { ok: false, error: 'rejected_junk_url' };
    }

    const feedCandidates: string[] = [];
    let htmlBody: string | null = null;
    let htmlFinalUrl = reach.normalized;
    // Try RSS only when URL looks like feed / response is XML; do not RSS-first on HTML pages
    const looksXml =
      /\.(xml|rss|atom)(\?|$)/i.test(reach.normalized) ||
      /\/(feed|rss|atom)(\/|\?|$)/i.test(reach.normalized);
    if (looksXml && !isBareHostUrl(reach.normalized)) {
      feedCandidates.push(reach.normalized);
    } else {
      const page = await this.urlFetch.fetchText(reach.normalized, { timeoutMs: 15_000 });
      if (page.ok && page.body) {
        const ct = (page.contentType || '').toLowerCase();
        htmlFinalUrl = page.finalUrl || reach.normalized;
        if (isJunkSuggestTargetUrl(htmlFinalUrl)) {
          return { ok: false, error: 'rejected_junk_url' };
        }
        if (ct.includes('xml') || ct.includes('rss') || ct.includes('atom')) {
          if (!isBareHostUrl(htmlFinalUrl)) feedCandidates.push(htmlFinalUrl);
        } else if (ct.includes('html') || page.body.trimStart().startsWith('<!')) {
          htmlBody = page.body;
          for (const found of discoverRssFeedUrlsFromHtml(page.body, htmlFinalUrl)) {
            if (!isJunkSuggestTargetUrl(found) && !isBareHostUrl(found)) {
              feedCandidates.push(found);
            }
          }
        }
      }
    }

    let lastError = 'rss_probe_failed';
    for (const feedUrl of [...new Set(feedCandidates)].slice(0, 5)) {
      const result = await this.tryCreateVerifiedRss({
        feedUrl,
        siteUrl: looksXml ? undefined : reach.normalized,
        displayName: input.displayName,
        note: input.note,
        expandOrigin: input.expandOrigin,
      });
      if (result.ok) return result;
      lastError = result.error || lastError;
      if (result.duplicate && result.sourceId) return result;
      if (result.error === 'previously_rejected') {
        /* Tombstone: try other candidates / HTML list */
      }
    }

    if (htmlBody) {
      return this.createSuggestedWebList({
        pageUrl: htmlFinalUrl,
        html: htmlBody,
        displayName: input.displayName,
        note: input.note,
        expandOrigin: input.expandOrigin,
      });
    }

    return { ok: false, error: lastError };
  }

  private async proposeWebListSelectors(
    pageUrl: string,
    html: string,
  ): Promise<{ ok: true; selectors: WebListSelectors } | { ok: false; error: string }> {
    if (!(await this.llmRouter.isTaskReady('webListSelectors'))) {
      return { ok: false, error: 'html_list_llm_not_configured' };
    }
    const compact = compactHtmlForWebListLlm(html);
    try {
      const { data } = await this.llmRouter.completeJsonForTask<Partial<WebListSelectors>>(
        'webListSelectors',
        webListSelectorSystemPrompt(),
        webListSelectorUserPrompt(pageUrl, compact),
        { invocationContext: 'internal' },
        { schemaKey: 'webListSelectors' },
      );
      const selectors = normalizeWebListSelectors(data);
      if (!selectors.listItemSelector) {
        return { ok: false, error: 'html_list_selector_failed' };
      }
      return { ok: true, selectors };
    } catch (e) {
      this.logger.warn({
        message: 'web_list_selector_llm_failed',
        pageUrl,
        err: e instanceof Error ? e.message : String(e),
      });
      return { ok: false, error: 'html_list_selector_failed' };
    }
  }

  /** Sample detail page readability or PDF reachability (log only, non-blocking); same exit policy as suggest. */
  private async probeWebListDetailSample(link: string): Promise<boolean> {
    try {
      const page = await this.urlFetch.fetchText(link, { timeoutMs: 10_000 });
      if (!page.ok) return false;
      const ct = (page.contentType || '').toLowerCase();
      if (ct.includes('pdf') || /\.pdf(\?|$)/i.test(link)) return true;
      const body = page.body || '';
      const text = body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      return text.length >= 80;
    } catch {
      return false;
    }
  }

  private async createSuggestedWebList(input: {
    pageUrl: string;
    html: string;
    displayName: string;
    note: string;
    expandOrigin: { monitorId: string; expandJobId: string; requestedAt: Date };
  }): Promise<{
    ok: boolean;
    sourceId?: string;
    kind?: string;
    duplicate?: boolean;
    verified?: boolean;
    itemCount?: number;
    error?: string;
  }> {
    const proposed = await this.proposeWebListSelectors(input.pageUrl, input.html);
    if (proposed.ok === false) return { ok: false, error: proposed.error };
    const { selectors } = proposed;

    let items = extractWebSourceItems({
      html: input.html,
      baseUrl: input.pageUrl,
      mode: 'list',
      listItemSelector: selectors.listItemSelector,
      linkSelector: selectors.linkSelector || undefined,
      titleSelector: selectors.titleSelector || undefined,
      publishedAtSelector: selectors.publishedAtSelector || undefined,
      maxItems: 80,
    });
    let scored = scoreWebListExtraction(items);
    if (!scored.ok) {
      // Retry same provider once (include failure reason in prompt)
      const retry = await this.proposeWebListSelectors(input.pageUrl, input.html);
      if (retry.ok) {
        items = extractWebSourceItems({
          html: input.html,
          baseUrl: input.pageUrl,
          mode: 'list',
          listItemSelector: retry.selectors.listItemSelector,
          linkSelector: retry.selectors.linkSelector || undefined,
          titleSelector: retry.selectors.titleSelector || undefined,
          publishedAtSelector: retry.selectors.publishedAtSelector || undefined,
          maxItems: 80,
        });
        scored = scoreWebListExtraction(items);
        if (scored.ok) Object.assign(selectors, retry.selectors);
      }
    }
    if (!scored.ok) {
      return { ok: false, error: scored.error || 'html_list_too_few_items' };
    }

    const sample = scored.goodItems[0];
    if (sample?.link) {
      const detailOk = await this.probeWebListDetailSample(sample.link);
      if (!detailOk) {
        this.logger.warn({
          message: 'web_list_detail_probe_weak',
          pageUrl: input.pageUrl,
          sampleLink: sample.link,
        });
      }
    }

    if (isJunkSuggestTargetUrl(input.pageUrl)) {
      return { ok: false, error: 'rejected_junk_url' };
    }
    const fingerprint = buildFingerprint(SOURCE_KIND.WEB, { webUrl: input.pageUrl });
    const existing = await this.findSuggestFingerprintState(fingerprint);
    if (existing.status === 'tombstone') {
      return { ok: false, duplicate: true, error: 'previously_rejected' };
    }
    if (existing.status === 'alive') {
      if (!existing.enabled) {
        await this.sourceModel
          .updateOne(
            { _id: existing.id },
            {
              $set: {
                enabled: true,
                expandOrigin: input.expandOrigin,
                'web.mode': 'list',
                'web.listItemSelector': selectors.listItemSelector,
                'web.linkSelector': selectors.linkSelector,
                'web.titleSelector': selectors.titleSelector,
                'web.publishedAtSelector': selectors.publishedAtSelector,
              },
            },
          )
          .exec();
      }
      let itemCount = 0;
      try {
        itemCount = await this.feedIngest.ingestOneWebSource(
          new Types.ObjectId(existing.id),
          {
            url: input.pageUrl,
            mode: 'list',
            listItemSelector: selectors.listItemSelector,
            linkSelector: selectors.linkSelector,
            titleSelector: selectors.titleSelector,
            publishedAtSelector: selectors.publishedAtSelector,
          },
          { notificationMode: 'historical_backfill' },
        );
      } catch {
        /* Existing source bindable */
      }
      return {
        ok: true,
        sourceId: existing.id,
        kind: SOURCE_KIND.WEB,
        duplicate: true,
        verified: true,
        itemCount,
      };
    }

    let sourceId = '';
    try {
      const dto = importRowToCreateDto({
        kind: SOURCE_KIND.WEB,
        displayName: input.displayName,
        enabled: true,
        note: input.note,
        web: {
          url: input.pageUrl,
          mode: 'list',
          listItemSelector: selectors.listItemSelector,
          linkSelector: selectors.linkSelector,
          titleSelector: selectors.titleSelector,
          publishedAtSelector: selectors.publishedAtSelector,
        },
      });
      const payload = await this.buildPayloadFromCreateDto(SYSTEM_EXPAND_ACTOR, dto);
      const doc = await this.sourceModel.create({
        ...payload,
        enabled: true,
        expandOrigin: input.expandOrigin,
        deletedAt: null,
      });
      sourceId = String(doc._id);
      await this.upsertSourceProfileVector(doc.toObject() as unknown as Record<string, unknown>);
      const itemCount = await this.feedIngest.ingestOneWebSource(
        new Types.ObjectId(sourceId),
        {
          url: input.pageUrl,
          mode: 'list',
          listItemSelector: selectors.listItemSelector,
          linkSelector: selectors.linkSelector,
          titleSelector: selectors.titleSelector,
          publishedAtSelector: selectors.publishedAtSelector,
        },
        { notificationMode: 'historical_backfill' },
      );
      if (itemCount <= 0) {
        await this.hardDeleteSuggested(sourceId);
        return { ok: false, error: 'html_list_ingest_empty' };
      }
      return {
        ok: true,
        sourceId,
        kind: SOURCE_KIND.WEB,
        verified: true,
        itemCount,
      };
    } catch (e) {
      if (sourceId) await this.hardDeleteSuggested(sourceId).catch(() => undefined);
      if (e instanceof ConflictException) {
        return { ok: false, duplicate: true, error: 'duplicate' };
      }
      return { ok: false, error: e instanceof Error ? e.message.slice(0, 200) : 'create_failed' };
    }
  }

  private async tryCreateVerifiedRss(input: {
    feedUrl: string;
    siteUrl?: string;
    displayName: string;
    note: string;
    expandOrigin: { monitorId: string; expandJobId: string; requestedAt: Date };
  }): Promise<{
    ok: boolean;
    sourceId?: string;
    kind?: string;
    duplicate?: boolean;
    verified?: boolean;
    itemCount?: number;
    error?: string;
  }> {
    const reach = await this.urlFetch.checkReachable(input.feedUrl, 'get_only');
    if (!reach.ok || !reach.normalized) {
      this.logUrlReachFail({ purpose: 'suggest:rss_feed', rawUrl: input.feedUrl, reach });
      return { ok: false, error: 'unreachable_feed' };
    }
    if (isJunkSuggestTargetUrl(reach.normalized) || isBareHostUrl(reach.normalized)) {
      return { ok: false, error: 'rejected_junk_url' };
    }
    const fingerprint = buildFingerprint(SOURCE_KIND.RSS, { rssFeedUrl: reach.normalized });
    const existing = await this.findSuggestFingerprintState(fingerprint);
    if (existing.status === 'tombstone') {
      return { ok: false, duplicate: true, error: 'previously_rejected' };
    }
    if (existing.status === 'alive') {
      if (!existing.enabled) {
        await this.sourceModel
          .updateOne(
            { _id: existing.id },
            {
              $set: {
                enabled: true,
                expandOrigin: input.expandOrigin,
              },
            },
          )
          .exec();
      }
      let itemCount = 0;
      try {
        itemCount = await this.feedIngest.ingestOneSource(
          new Types.ObjectId(existing.id),
          reach.normalized,
          { notificationMode: 'historical_backfill' },
        );
      } catch {
        /* Existing source bindable; trial fetch failure non-blocking */
      }
      return {
        ok: true,
        sourceId: existing.id,
        kind: SOURCE_KIND.RSS,
        duplicate: true,
        verified: true,
        itemCount,
      };
    }

    let probeCount = 0;
    try {
      probeCount = await this.feedIngest.probeRssFeedItemCount(reach.normalized);
    } catch (e) {
      this.logger.warn({
        message: 'suggest_rss_probe_failed',
        feedUrl: reach.normalized,
        err: e instanceof Error ? e.message : String(e),
      });
      return { ok: false, error: 'rss_probe_failed' };
    }
    if (probeCount <= 0) {
      return { ok: false, error: 'no_items_in_feed' };
    }

    let sourceId = '';
    try {
      const dto = importRowToCreateDto({
        kind: SOURCE_KIND.RSS,
        displayName: input.displayName,
        enabled: true,
        note: input.note,
        rss: {
          feedUrl: reach.normalized,
          ...(input.siteUrl && isValidHttpUrl(input.siteUrl) ? { siteUrl: input.siteUrl } : {}),
        },
      });
      const payload = await this.buildPayloadFromCreateDto(SYSTEM_EXPAND_ACTOR, dto);
      const doc = await this.sourceModel.create({
        ...payload,
        enabled: true,
        expandOrigin: input.expandOrigin,
        deletedAt: null,
      });
      sourceId = String(doc._id);
      await this.upsertSourceProfileVector(doc.toObject() as unknown as Record<string, unknown>);
      const itemCount = await this.feedIngest.ingestOneSource(
        new Types.ObjectId(sourceId),
        reach.normalized,
        { notificationMode: 'historical_backfill' },
      );
      if (itemCount <= 0) {
        await this.hardDeleteSuggested(sourceId);
        return { ok: false, error: 'no_items_in_feed' };
      }
      return {
        ok: true,
        sourceId,
        kind: SOURCE_KIND.RSS,
        verified: true,
        itemCount,
      };
    } catch (e) {
      if (sourceId) await this.hardDeleteSuggested(sourceId).catch(() => undefined);
      if (e instanceof ConflictException) {
        return { ok: false, duplicate: true, error: 'duplicate' };
      }
      return { ok: false, error: e instanceof Error ? e.message.slice(0, 200) : 'create_failed' };
    }
  }

  /** Upload avatar to R2: magic-byte check + content-hash key (idempotent dedupe). */
  async uploadAvatarBuffer(buffer: Buffer): Promise<{ avatarKey: string; avatarUrl: string }> {
    if (buffer.length > SOURCE_AVATAR_MAX_BYTES) throw new BadRequestException('image_too_large');
    const ext = sniffAvatarExt(buffer);
    if (!ext) throw new BadRequestException('invalid_image_type');
    const avatarKey = buildSourceAvatarKey(buffer, ext);
    await this.storage.put(avatarKey, buffer, avatarMimeForExt(ext));
    return { avatarKey, avatarUrl: this.storage.publicUrl(avatarKey) };
  }

  /**
   * Rehost social platform avatar to R2 (best-effort): log and null on failure, non-blocking.
   * URL from platform API resolve; still https-only with image magic and size checks.
   */
  private async rehostExternalAvatar(rawUrl: string): Promise<string | null> {
    const url = rawUrl.trim();
    if (!url || !this.storage.isEnabled()) return null;
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:') return null;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      let buffer: Buffer;
      try {
        const resp = await fetch(url, { signal: controller.signal, redirect: 'follow' });
        if (!resp.ok) return null;
        const lenHeader = Number(resp.headers.get('content-length') ?? 0);
        if (lenHeader > SOURCE_AVATAR_MAX_BYTES) return null;
        const bytes = await resp.arrayBuffer();
        if (bytes.byteLength > SOURCE_AVATAR_MAX_BYTES) return null;
        buffer = Buffer.from(bytes);
      } finally {
        clearTimeout(timer);
      }
      const ext = sniffAvatarExt(buffer);
      if (!ext) return null;
      const avatarKey = buildSourceAvatarKey(buffer, ext);
      await this.storage.put(avatarKey, buffer, avatarMimeForExt(ext));
      return avatarKey;
    } catch (e) {
      this.logger.warn({ message: '社交头像转存 R2 失败', url, error: e instanceof Error ? e.message : String(e) });
      return null;
    }
  }

  private async upsertSourceProfileVector(doc: Record<string, unknown>): Promise<void> {
    if (!this.embeddings.isEnabled() || !this.vectorStore.isEnabled()) return;
    const id = String(doc._id ?? '');
    if (!Types.ObjectId.isValid(id)) return;
    try {
      const profile = normalizeSourceProfile(doc.sourceProfile as SourceProfilePayload | null | undefined, {
        updatedAt: (doc.sourceProfile as SourceProfilePayload | undefined)?.updatedAt ?? null,
      });
      const social = doc.social as { platform?: string; screenName?: string; bio?: string } | null | undefined;
      const text = buildSourceProfileText({
        displayName: String(doc.displayName ?? ''),
        kind: String(doc.kind ?? ''),
        profile,
        social,
      });
      if (!text.trim()) return;
      const vectors = await this.embeddings.embedBatch([text], {
        textType: EMBEDDING_TEXT_TYPE.Document,
      });
      const vector = vectors[0];
      if (!vector?.length) return;
      const payload: SourceProfileVectorPayload = {
        sourceId: id,
        kind: String(doc.kind ?? ''),
        displayName: String(doc.displayName ?? ''),
        sourceRole: profile.sourceRole,
        tags: profile.tags,
        geoMarkets: profile.geoMarkets,
        verticals: profile.verticals,
        industries: profile.industries,
        languages: profile.languages,
        contentTypes: profile.contentTypes,
        updateCadence: profile.updateCadence,
        audience: profile.audience,
        enabled: doc.enabled !== false,
        deletedAt: doc.deletedAt instanceof Date ? doc.deletedAt.toISOString() : null,
      };
      await this.vectorStore.upsertSourceProfile(id, vector, payload);
    } catch (e) {
      this.logger.warn({
        message: '信源画像向量写入失败（信源已保存，可稍后编辑重试）',
        sourceId: id,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }

  private async buildPayloadFromCreateDto(
    _actingUserId: string,
    dto: CreateSourceDto & { importViaJson?: boolean },
  ): Promise<{
    kind: SourceKind;
    displayName: string;
    fingerprint: string;
    rss?: { feedUrl: string; siteUrl?: string; titleHint?: string };
    web?: {
      url: string;
      mode: SourceWebMode;
      listItemSelector: string;
      linkSelector: string;
      titleSelector: string;
      summarySelector: string;
      publishedAtSelector: string;
      includePatterns: string[];
      excludePatterns: string[];
      lastContentHash: string;
      lastSuccessAt: null;
      lastErrorAt: null;
      lastError: string;
    };
    social?: {
      platform: SocialPlatform;
      userId: string;
      screenName: string;
      profileUrl: string;
      bio: string;
      lastSeenPostId: null;
      lastSuccessAt: null;
      lastErrorAt: null;
      lastError: string;
    };
    sourceProfile: SourceProfilePayload;
    note: string;
    avatarKey: string | null;
  }> {
    this.validateCreateShape(dto);
    const avatarTrim = dto.avatarKey?.trim();
    if (avatarTrim && !isValidSourceAvatarKey(avatarTrim)) throw new BadRequestException('invalid_avatar_key');
    let resolvedAvatarKey: string | null = avatarTrim || null;

    const kind = dto.kind;
    let rss: { feedUrl: string; siteUrl?: string; titleHint?: string } | undefined;
    let web:
      | {
          url: string;
          mode: SourceWebMode;
          listItemSelector: string;
          linkSelector: string;
          titleSelector: string;
          summarySelector: string;
          publishedAtSelector: string;
          includePatterns: string[];
          excludePatterns: string[];
          lastContentHash: string;
          lastSuccessAt: null;
          lastErrorAt: null;
          lastError: string;
        }
      | undefined;
    let social:
      | {
          platform: SocialPlatform;
          userId: string;
          screenName: string;
          profileUrl: string;
          bio: string;
          lastSeenPostId: null;
          lastSuccessAt: null;
          lastErrorAt: null;
          lastError: string;
        }
      | undefined;
    let fingerprint: string | null = null;

    if (kind === SOURCE_KIND.RSS) {
      const raw = dto.rss!.feedUrl;
      if (!isValidHttpUrl(raw)) throw new BadRequestException('invalid_feed_url');
      const reach = await this.urlFetch.checkReachable(raw, 'get_only');
      if (!reach.ok || !reach.normalized) {
        this.logUrlReachFail({ purpose: 'create:rss.feedUrl', rawUrl: raw, reach });
        throw new BadRequestException('invalid_feed_url');
      }
      const siteUrl = dto.rss!.siteUrl?.trim();
      rss = {
        feedUrl: reach.normalized,
        ...(siteUrl && isValidHttpUrl(siteUrl) ? { siteUrl } : {}),
        ...(dto.rss!.titleHint?.trim() ? { titleHint: dto.rss!.titleHint.trim() } : {}),
      };
      fingerprint = buildFingerprint(SOURCE_KIND.RSS, { rssFeedUrl: reach.normalized });
    } else if (kind === SOURCE_KIND.WEB) {
      const raw = dto.web!.url;
      if (!isValidHttpUrl(raw)) throw new BadRequestException('invalid_web_url');
      const reach = await this.urlFetch.checkReachable(raw, 'get_only');
      if (!reach.ok || !reach.normalized) {
        this.logUrlReachFail({ purpose: 'create:web.url', rawUrl: raw, reach });
        throw new BadRequestException('invalid_web_url');
      }
      web = this.normalizeWebPayload({ ...dto.web!, url: reach.normalized });
      fingerprint = buildFingerprint(SOURCE_KIND.WEB, { webUrl: reach.normalized });
    } else if (kind === SOURCE_KIND.SOCIAL) {
      const platformRaw = dto.social!.platform;
      const platform = parseSocialPlatform(platformRaw);
      if (!platform) throw new BadRequestException('unsupported_social_platform');
      const screenName = dto.social!.screenName.replace(/^@/, '').trim();
      if (!screenName) throw new BadRequestException('social_screen_name_required');

      let userId = dto.social!.userId?.trim() ?? '';
      let profileUrl = dto.social!.profileUrl?.trim() ?? '';
      let bio = dto.social!.bio?.trim() ?? '';

      if (!userId || !/^\d+$/.test(userId)) {
        if (dto.importViaJson) {
          throw new BadRequestException('social_user_id_required');
        }
        const resolved =
          platform === SOCIAL_PLATFORM.X
            ? await this.socialXResolver.resolveByScreenName(screenName)
            : await this.socialTruthResolver.resolveByScreenName(screenName);
        userId = resolved.userId;
        profileUrl = profileUrl || resolved.profileUrl;
        bio = bio || resolved.bio;
        const displayNameTrim = dto.displayName?.trim();
        if (!displayNameTrim || displayNameTrim.replace(/^@/, '').toLowerCase() === screenName.toLowerCase()) {
          dto.displayName = resolved.displayName;
        }
        if (!resolvedAvatarKey && resolved.avatarUrl) {
          resolvedAvatarKey = await this.rehostExternalAvatar(resolved.avatarUrl);
        }
      } else if (!profileUrl) {
        profileUrl = socialProfileUrl(platform, screenName);
      }

      social = {
        platform,
        userId,
        screenName,
        profileUrl,
        bio,
        lastSeenPostId: null,
        lastSuccessAt: null,
        lastErrorAt: null,
        lastError: '',
      };
      fingerprint = buildFingerprint(SOURCE_KIND.SOCIAL, {
        socialPlatform: platform,
        socialUserId: userId,
      });
    } else {
      throw new BadRequestException('invalid_kind');
    }

    if (!fingerprint) throw new BadRequestException('invalid_fingerprint');

    const note = (dto.note ?? '').trim();
    const sourceProfile = normalizeSourceProfile(dto.sourceProfile, {
      fallbackSummary: defaultSourceProfileSummary({
        kind,
        displayName: dto.displayName,
        note,
        social,
      }),
      fallbackSourceRole: kind === SOURCE_KIND.SOCIAL ? 'individual' : 'media',
      fallbackConfidence: dto.sourceProfile ? 'mixed' : 'auto',
    });

    return {
      kind,
      displayName: dto.displayName.trim(),
      fingerprint,
      rss,
      web,
      social,
      sourceProfile,
      note,
      avatarKey: resolvedAvatarKey,
    };
  }

  private validateCreateShape(dto: CreateSourceDto): void {
    const { kind, rss, web } = dto;
    if (kind === SOURCE_KIND.RSS) {
      if (!rss?.feedUrl) throw new BadRequestException('rss_required');
      if (dto.social) throw new BadRequestException('extra_payload');
      if (web) throw new BadRequestException('extra_payload');
      return;
    }
    if (kind === SOURCE_KIND.WEB) {
      if (!web?.url) throw new BadRequestException('web_required');
      if (rss || dto.social) throw new BadRequestException('extra_payload');
      return;
    }
    if (kind === SOURCE_KIND.SOCIAL) {
      if (!dto.social?.screenName?.trim()) throw new BadRequestException('social_required');
      if (rss) throw new BadRequestException('extra_payload');
      if (web) throw new BadRequestException('extra_payload');
      return;
    }
    throw new BadRequestException('invalid_kind');
  }

  private normalizeStringList(values: string[] | undefined, max: number): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const value of values ?? []) {
      const t = value.trim();
      if (!t) continue;
      const k = t.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(t.slice(0, 200));
      if (out.length >= max) break;
    }
    return out;
  }

  private normalizeWebPayload(input: {
    url: string;
    mode?: SourceWebMode;
    listItemSelector?: string;
    linkSelector?: string;
    titleSelector?: string;
    summarySelector?: string;
    publishedAtSelector?: string;
    includePatterns?: string[];
    excludePatterns?: string[];
  }) {
    return {
      url: input.url.trim(),
      mode: input.mode ?? 'list',
      listItemSelector: input.listItemSelector?.trim() ?? '',
      linkSelector: input.linkSelector?.trim() ?? '',
      titleSelector: input.titleSelector?.trim() ?? '',
      summarySelector: input.summarySelector?.trim() ?? '',
      publishedAtSelector: input.publishedAtSelector?.trim() ?? '',
      includePatterns: this.normalizeStringList(input.includePatterns, 20),
      excludePatterns: this.normalizeStringList(input.excludePatterns, 20),
      lastContentHash: '',
      lastSuccessAt: null,
      lastErrorAt: null,
      lastError: '',
    };
  }

  private async applyUpdate(_actingUserId: string, existing: SourceDocument, dto: UpdateSourceDto) {
    const $set: Record<string, unknown> = {};

    if (dto.displayName != null) $set.displayName = dto.displayName.trim();
    if (dto.note != null) $set.note = dto.note.trim();
    if (dto.avatarKey !== undefined) {
      const raw = dto.avatarKey === null ? '' : dto.avatarKey.trim();
      if (raw && !isValidSourceAvatarKey(raw)) throw new BadRequestException('invalid_avatar_key');
      $set.avatarKey = raw || null;
    }

    if (dto.enabled != null) $set.enabled = dto.enabled;
    if (dto.sortOrder != null) $set.sortOrder = dto.sortOrder;
    if (dto.pollIntervalSec !== undefined) {
      $set.pollIntervalSec =
        dto.pollIntervalSec != null && Number.isFinite(dto.pollIntervalSec) ? dto.pollIntervalSec : null;
    }

    if (dto.sourceProfile != null) {
      const currentProfile = existing.sourceProfile as SourceProfilePayload | null | undefined;
      const mergedProfile = {
        ...(currentProfile ?? {}),
        ...dto.sourceProfile,
      };
      $set.sourceProfile = normalizeSourceProfile(mergedProfile, {
        fallbackSummary: defaultSourceProfileSummary({
          kind: existing.kind as SourceKind,
          displayName: dto.displayName ?? existing.displayName,
          note: dto.note ?? existing.note,
        social: existing.social as { platform?: SocialPlatform; screenName?: string; bio?: string } | undefined,
      }),
        fallbackSourceRole: currentProfile?.sourceRole,
        fallbackConfidence: 'mixed',
      });
    }

    const kind = existing.kind as SourceKind;

    if (dto.rss != null && kind === SOURCE_KIND.RSS) {
      const cur = existing.rss as { feedUrl?: string; siteUrl?: string; titleHint?: string } | undefined;
      const raw = dto.rss.feedUrl ?? cur?.feedUrl;
      if (!raw || !isValidHttpUrl(raw)) throw new BadRequestException('invalid_feed_url');
      const reach = await this.urlFetch.checkReachable(raw, 'get_only');
      if (!reach.ok || !reach.normalized) {
        this.logUrlReachFail({ purpose: 'update:rss.feedUrl', rawUrl: raw, reach });
        throw new BadRequestException('invalid_feed_url');
      }
      const siteUrl = (dto.rss.siteUrl ?? cur?.siteUrl)?.trim();
      const titleHint = (dto.rss.titleHint ?? cur?.titleHint)?.trim();
      $set.rss = {
        feedUrl: reach.normalized,
        ...(siteUrl && isValidHttpUrl(siteUrl) ? { siteUrl } : {}),
        ...(titleHint ? { titleHint } : {}),
      };
      const fp = buildFingerprint(SOURCE_KIND.RSS, { rssFeedUrl: reach.normalized });
      if (!fp) throw new BadRequestException('invalid_fingerprint');
      $set.fingerprint = fp;
    }
    if (dto.web != null && kind === SOURCE_KIND.WEB) {
      const cur = existing.web as
        | {
            url?: string;
            mode?: SourceWebMode;
            listItemSelector?: string;
            linkSelector?: string;
            titleSelector?: string;
            summarySelector?: string;
            publishedAtSelector?: string;
            includePatterns?: string[];
            excludePatterns?: string[];
            lastContentHash?: string;
            lastSuccessAt?: Date | null;
            lastErrorAt?: Date | null;
            lastError?: string;
          }
        | undefined;
      const raw = dto.web.url ?? cur?.url;
      if (!raw || !isValidHttpUrl(raw)) throw new BadRequestException('invalid_web_url');
      const reach = await this.urlFetch.checkReachable(raw, 'get_only');
      if (!reach.ok || !reach.normalized) {
        this.logUrlReachFail({ purpose: 'update:web.url', rawUrl: raw, reach });
        throw new BadRequestException('invalid_web_url');
      }
      const next = this.normalizeWebPayload({
        url: reach.normalized,
        mode: dto.web.mode ?? cur?.mode ?? 'list',
        listItemSelector: dto.web.listItemSelector ?? cur?.listItemSelector,
        linkSelector: dto.web.linkSelector ?? cur?.linkSelector,
        titleSelector: dto.web.titleSelector ?? cur?.titleSelector,
        summarySelector: dto.web.summarySelector ?? cur?.summarySelector,
        publishedAtSelector: dto.web.publishedAtSelector ?? cur?.publishedAtSelector,
        includePatterns: dto.web.includePatterns ?? cur?.includePatterns,
        excludePatterns: dto.web.excludePatterns ?? cur?.excludePatterns,
      });
      $set.web = {
        ...next,
        lastContentHash: cur?.lastContentHash ?? '',
        lastSuccessAt: cur?.lastSuccessAt ?? null,
        lastErrorAt: cur?.lastErrorAt ?? null,
        lastError: cur?.lastError ?? '',
      };
      const fp = buildFingerprint(SOURCE_KIND.WEB, { webUrl: reach.normalized });
      if (!fp) throw new BadRequestException('invalid_fingerprint');
      $set.fingerprint = fp;
    }
    if (dto.social != null && kind === SOURCE_KIND.SOCIAL) {
      const cur = existing.social as
        | { screenName?: string; profileUrl?: string; userId?: string; platform?: string; bio?: string }
        | undefined;
      const screenName = (dto.social.screenName ?? cur?.screenName)?.replace(/^@/, '').trim();
      if (dto.social.screenName != null && !screenName) {
        throw new BadRequestException('social_screen_name_required');
      }
      const profileUrl = dto.social.profileUrl?.trim() ?? cur?.profileUrl;
      const bio = dto.social.bio?.trim() ?? cur?.bio ?? '';
      const platform = (cur?.platform ?? SOCIAL_PLATFORM.X) as SocialPlatform;
      const socialOut: Record<string, unknown> = {
        platform,
        userId: cur?.userId,
        screenName: screenName ?? cur?.screenName,
        profileUrl: profileUrl ?? cur?.profileUrl,
        bio,
      };
      if (dto.social.screenName != null && screenName && screenName !== cur?.screenName) {
        socialOut.profileUrl = profileUrl || socialProfileUrl(platform, screenName);
      }
      $set.social = { ...cur, ...socialOut };
    }

    if (!Object.keys($set).length) {
      return this.serialize(existing.toObject() as unknown as Record<string, unknown>);
    }

    try {
      const updated = await this.sourceModel
        .findOneAndUpdate({ _id: existing._id, ...notDeletedFilter() }, { $set }, { new: true })
        .lean()
        .exec();
      if (!updated) throw new NotFoundException('source_not_found');
      await this.upsertSourceProfileVector(updated as Record<string, unknown>);
      return this.serialize(updated as Record<string, unknown>);
    } catch (e: unknown) {
      if (e && typeof e === 'object' && 'code' in e && (e as { code: number }).code === 11000) {
        throw new ConflictException('source_duplicate');
      }
      throw e;
    }
  }
}
