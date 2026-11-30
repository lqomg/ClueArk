import {
  BadRequestException,
  ForbiddenException,
  forwardRef,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  Monitor,
  MonitorDocument,
  normalizeMonitorCreateHints,
  type MonitorCreateHint,
  type MonitorProductStatus,
} from './schemas/monitor.schema';
import {
  evaluateSourceCoverage,
  type CoverageEvalSourceMeta,
  type MonitorSourceCoverageStatus,
} from './monitor-source-coverage.util';
import { isWeakPrimaryCandidate } from './monitor-weak-primary.util';
import { Source, SourceDocument } from '../sources/schemas/source.schema';
import { FeedSimEmbeddingService } from '../feed-items/feed-sim-embedding.service';
import {
  EMBEDDING_TEXT_TYPE,
  MONITOR_RETRIEVAL_INSTRUCT,
} from '../feed-items/feed-embedding.types';
import { MonitorPipelineService } from '../monitor-pipeline/monitor-pipeline.service';
import { AlertDerivedMetricsService } from '../intel-agent/alert/alert-derived-metrics.service';
import { GateDecisionService } from '../intel-agent/alert/gate-decision.service';
import { DevelopmentsService } from '../intel-agent/developments/developments.service';
import {
  buildPatrolPulsePublic,
  emptyPatrolPulse,
  maxDate,
  PATROL_STATS_RECENT_HOURS,
  sourcePatrolAt,
  type PatrolDutyReportPublic,
  type PatrolPulsePublic,
} from './patrol-pulse.util';
import { DevelopmentsReadLocalizationService } from '../intel-agent/developments/developments-read-localization.service';
import { DevelopmentsLocalizeJobService } from '../intel-agent/developments/developments-localize-job.service';
import { NotificationsService } from '../intel-agent/notifications/notifications.service';
import { UserPreferencesService } from '../users/user-preferences.service';
import { MonitoredSourcesService } from './monitored-sources.service';
import { JobSchedulerService } from '../job-center/job-scheduler.service';
import { VectorStoreService } from '../vector-store/vector-store.service';
import type { PatchMonitorSourcesDto } from './dto/patch-monitor-sources.dto';
import type { PatchMonitorTopicScopeDto } from './dto/patch-monitor-topic-scope.dto';
import { LoggerService } from '../logger';
import {
  serializeMonitorPublic,
  normalizeSourceCoverageStatusValue,
  redactMonitorForNonOwner,
  type MonitorPublic,
} from './monitor.serialize';
import {
  resolveAppDefaultLocale,
  type SupportedLocale,
} from '../../common/utils/locale.utils';
import {
  FALLBACK_APP_TIME_ZONE,
  isValidIanaTimeZone,
} from '../../common/utils/timezone.utils';
import { emptySevenDayTrend } from './monitor-intelligence.util';
import { SystemSettingsService } from '../system-settings/system-settings.service';
import {
  normalizeMonitorTrackMode,
  normalizeMonitorNotifyPolicy,
} from './monitor-track.types';
import {
  MONITOR_FEED_STRICTNESS,
  MONITOR_SOURCE_ROLE,
  normalizeFeedStrictness,
  normalizeMonitorSourceBindings,
  normalizeMonitorSourceRole,
  sourceIdsFromBindings,
  type MonitorSourceRole,
  type NormalizedMonitorSourceBinding,
} from './monitor-source-role';
import {
  buildActivateSourceBindings,
  normalizeActivateBoundSourcesMode,
  resolveActivateSourceIds,
  type ActivateBoundSourcesMode,
} from './activate-bound-sources.util';
import {
  applyPrimarySubjectFeedInference,
  type PrimarySubjectInferenceSource,
} from './monitor-primary-subject-inference.util';
import { normalizeMinCosine } from './monitor-match.util';
import { buildMonitorMatchText } from './monitor-match-text.util';
import {
  normalizeTopicScope,
  topicScopeEquals,
  type MonitorTopicScope,
} from './topic-scope.util';
import { isMonitorDeleted, MONITOR_DELETED_SKIP } from './monitor-deleted.util';
import {
  normalizeMonitorBaselineStatus,
  type MonitorBaselineStatus,
} from './monitor-baseline-status.util';
import { normalizeLlmSourceObjectId } from './llm-source-id.util';
import { MonitorTuningService } from '../monitor-tuning/monitor-tuning.service';
import { MonitorSubscriptionsService } from '../monitor-subscriptions/monitor-subscriptions.service';
import {
  resolveMonitorDescriptionI18n,
  resolveMonitorTitleI18n,
  type MonitorDescriptionI18nMap,
  type MonitorTitleI18nMap,
} from './monitor-title-i18n.util';
import { normalizePublicMonitorCategory, type PublicMonitorCategory } from './public-monitor-category';
import {
  boundSourceChipsFromDocs,
  type MonitorBoundSourceChip,
} from './monitor-bound-source-chip.util';
import { OBJECT_STORAGE, type ObjectStorage } from '../object-storage/object-storage.types';
import { UsersService } from '../users/users.service';
import {
  developmentOpenPath,
  developmentSharePath,
  topicOpenPath,
  topicSharePath,
  truncateShareDescription,
  type DevelopmentShareCardMeta,
  type MonitorShareCardMeta,
} from './monitor-share-card.util';

function notDeletedFilter(): Record<string, unknown> {
  return { $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }] };
}

export type { MonitorPublic } from './monitor.serialize';

/** Lightweight metrics for overview sidebar cards (same time window as intel) */
export type MonitorOverviewCardPublic = {
  monitorId: string;
  heatIndex: number | null;
  newLast24h: number;
  lastActivityAt: string | null;
  trend: { date: string; count: number }[];
};

/** GET /monitors embedded lightweight metrics per row (no monitorId; same as parent id) */
export type MonitorListMetricsPublic = Omit<MonitorOverviewCardPublic, 'monitorId'>;

export type MonitorListItemPublic = MonitorPublic & {
  createStatus: string;
  createStep: string;
  baselineStatus: MonitorBaselineStatus;
  createHints: MonitorCreateHint[];
  metrics: MonitorListMetricsPublic;
  preview?: MonitorListPreviewPublic;
};

/** GET /monitors/has-any: whether readable set is non-empty and count (owned ∪ subscribed official), no metrics */
export type HasReadableMonitorsPublic = {
  hasMonitors: boolean;
  count: number;
};

/** GET /monitors?includePreview=1 card summary (not full development/alert documents) */
export type MonitorListDevelopmentPreviewPublic = {
  id: string;
  title: string;
  summary: string;
  lastMeaningfulAt: string | null;
  timelineAt: string;
  occurredAt: string;
  createdAt: string | null;
  primarySourceDisplayName?: string;
  primarySourceAvatarUrl?: string | null;
  sourcePreviews?: Array<{
    sourceId: string;
    displayName: string;
    avatarUrl: string | null;
  }>;
};

export type MonitorListPreviewPublic = {
  development: MonitorListDevelopmentPreviewPublic | null;
  alertQuote: string | null;
};

export type MonitorCreateStep =
  | 'understand'
  | 'describe'
  | 'sources'
  | 'embedding'
  | 'saving'
  | 'backfill'
  | 'bootstrap'
  | 'done';

const MONITOR_CREATE_STEPS: MonitorCreateStep[] = [
  'understand',
  'describe',
  'sources',
  'embedding',
  'saving',
  'backfill',
  'bootstrap',
  'done',
];

export type MonitorCreateStatusPublic = {
  monitorId: string;
  createStatus: 'processing' | 'ready' | 'failed';
  createStep: MonitorCreateStep;
  createError: string | null;
  sourceCoverageStatus: MonitorSourceCoverageStatus;
  baselineStatus: MonitorBaselineStatus;
  /** Create-phase user hint codes; legacy clients may ignore */
  createHints: MonitorCreateHint[];
  productStatus: MonitorProductStatus;
};

type OfficialCatalogRecentDevelopment = {
  id: string;
  title: string;
  /** Timeline primary timestamp (UTC ISO); for display */
  timelineAt: string | null;
  timePrecision: 'instant' | 'day';
};

type OfficialCatalogCachedRow = {
  id: string;
  title: string;
  description: string;
  topicPrompt: string;
  sourceCount: number;
  createStatus: string;
  heatIndex: number | null;
  newLast24h: number;
  lastActivityAt: string | null;
  publicCategory: PublicMonitorCategory;
  coverImageUrl: string;
  ownerUserId: string;
  recentDevelopments: OfficialCatalogRecentDevelopment[];
};

type OfficialReadyMetaCachedRow = {
  id: string;
  title: string;
  coverImageUrl: string | null;
  ownerUserId: string;
};

/** Official catalog for site/discovery: not real-time, 1h in-process cache */
const OFFICIAL_CATALOG_CACHE_TTL_MS = 60 * 60 * 1000;
/** Recommend tab metadata short cache */
const OFFICIAL_READY_META_CACHE_TTL_MS = 30_000;

@Injectable()
export class MonitorsService {
  private readonly logger: LoggerService;
  /** Official catalog: metadata + metrics + latest developments, per locale bucket, 1h TTL */
  private readonly officialCatalogBaseCache = new Map<
    string,
    { expiresAt: number; rows: OfficialCatalogCachedRow[] }
  >();
  /** Same locale concurrent cache miss computed once */
  private readonly officialCatalogInflight = new Map<
    string,
    Promise<OfficialCatalogCachedRow[]>
  >();
  /** Recommend tab official metadata, per locale bucket, 30s TTL */
  private readonly officialReadyMetaCache = new Map<
    string,
    { expiresAt: number; rows: OfficialReadyMetaCachedRow[] }
  >();

  constructor(
    @InjectModel(Monitor.name) private readonly monitorModel: Model<MonitorDocument>,
    @InjectModel(Source.name) private readonly sourceModel: Model<SourceDocument>,
    private readonly embeddings: FeedSimEmbeddingService,
    private readonly monitoredSources: MonitoredSourcesService,
    private readonly scheduler: JobSchedulerService,
    private readonly vectorStore: VectorStoreService,
    private readonly pipeline: MonitorPipelineService,
    loggerService: LoggerService,
    private readonly userPreferences: UserPreferencesService,
    private readonly systemSettings: SystemSettingsService,
    private readonly alertMetrics: AlertDerivedMetricsService,
    @Inject(forwardRef(() => GateDecisionService))
    private readonly gateDecisions: GateDecisionService,
    private readonly developments: DevelopmentsService,
    private readonly developmentLocalization: DevelopmentsReadLocalizationService,
    private readonly notifications: NotificationsService,
    private readonly monitorTuning: MonitorTuningService,
    private readonly subscriptions: MonitorSubscriptionsService,
    private readonly localizeJob: DevelopmentsLocalizeJobService,
    private readonly usersService: UsersService,
    private readonly config: ConfigService,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
  ) {
    this.logger = loggerService.createLogger(MonitorsService.name);
  }

  getShareWebBaseUrl(): string {
    const raw = String(this.config.get<string>('WEB_BASE_URL') ?? '').trim();
    return raw.replace(/\/+$/, '') || 'https://clueark.com';
  }

  /**
   * Public share card metadata: title / description / cover / recent developments; no auth.
   * Readable with monitorId (privacy tier A).
   */
  async getShareCardMeta(
    monitorId: string,
    localeRaw?: string | null,
  ): Promise<MonitorShareCardMeta> {
    if (!Types.ObjectId.isValid(monitorId)) {
      throw new NotFoundException('monitor_not_found');
    }
    const doc = await this.monitorModel
      .findOne({ _id: new Types.ObjectId(monitorId), ...notDeletedFilter() })
      .select({
        title: 1,
        titleI18n: 1,
        description: 1,
        descriptionI18n: 1,
        topicPrompt: 1,
        coverImageUrl: 1,
        isOfficial: 1,
        sourceIds: 1,
      })
      .lean()
      .exec();
    if (!doc) {
      throw new NotFoundException('monitor_not_found');
    }
    const locale = String(localeRaw ?? '').trim() || 'en';
    const title = resolveMonitorTitleI18n(
      doc.titleI18n as MonitorTitleI18nMap | undefined,
      locale,
      String(doc.title ?? ''),
    );
    const descriptionRaw = resolveMonitorDescriptionI18n(
      doc.descriptionI18n as MonitorDescriptionI18nMap | undefined,
      locale,
      String(doc.description ?? '').trim() || String(doc.topicPrompt ?? ''),
    );
    const cover = String(doc.coverImageUrl ?? '').trim();
    const sourceIds = ((doc as { sourceIds?: unknown }).sourceIds ?? []) as unknown[];
    const sourceCount = sourceIds
      .map((id) => String(id ?? '').trim())
      .filter(Boolean).length;
    const listed = await this.developments.listForMonitor(monitorId, {
      page: 1,
      pageSize: 3,
    });
    const localized = await this.developmentLocalization.localizeDevelopments(
      listed.items,
      locale,
      {},
      { waitForLlm: false },
    );
    return {
      kind: 'topic',
      id: String(doc._id),
      title: title.trim() || 'ClueArk',
      description: truncateShareDescription(descriptionRaw),
      bodyDescription: truncateShareDescription(descriptionRaw, 600),
      coverImageUrl: cover || null,
      isOfficial: Boolean(doc.isOfficial),
      sharePath: topicSharePath(String(doc._id)),
      openPath: topicOpenPath(String(doc._id)),
      sourceCount,
      developmentCount: listed.total,
      recentDevelopments: localized.map((d) => ({
        id: d.id,
        title: String(d.title ?? '').trim() || '进展',
        summary: truncateShareDescription(String(d.summary ?? ''), 160),
      })),
    };
  }

  /**
   * Public development share metadata: summary / why it matters / evidence titles; no auth.
   */
  async getDevelopmentShareCardMeta(
    developmentId: string,
    localeRaw?: string | null,
  ): Promise<DevelopmentShareCardMeta> {
    if (!Types.ObjectId.isValid(developmentId)) {
      throw new NotFoundException('development_not_found');
    }
    const item = await this.developments.getById(developmentId);
    if (!item) {
      throw new NotFoundException('development_not_found');
    }
    const monitorId = item.monitorId;
    if (!Types.ObjectId.isValid(monitorId)) {
      throw new NotFoundException('development_not_found');
    }
    const doc = await this.monitorModel
      .findOne({ _id: new Types.ObjectId(monitorId), ...notDeletedFilter() })
      .select({
        title: 1,
        titleI18n: 1,
        coverImageUrl: 1,
        isOfficial: 1,
      })
      .lean()
      .exec();
    if (!doc) {
      throw new NotFoundException('development_not_found');
    }
    const locale = String(localeRaw ?? '').trim() || 'en';
    const [localized] = await this.developmentLocalization.localizeDevelopments(
      [item],
      locale,
      {},
      { waitForLlm: false },
    );
    const monitorTitle = resolveMonitorTitleI18n(
      doc.titleI18n as MonitorTitleI18nMap | undefined,
      locale,
      String(doc.title ?? ''),
    );
    const cover = String(doc.coverImageUrl ?? '').trim();
    const title = String(localized?.title ?? item.title ?? '').trim() || '进展';
    const summaryRaw = String(localized?.summary ?? item.summary ?? '').trim();
    const whyItMatters = String(localized?.whyItMatters ?? item.whyItMatters ?? '').trim();
    const evidenceTitles = await this.developments.listFeedItemTitles(
      item.evidenceItemIds ?? [],
      8,
    );
    const previewCount = (item.sourcePreviews ?? []).filter((s) =>
      String(s.displayName ?? '').trim(),
    ).length;
    const sourceCount =
      previewCount ||
      (String(item.primarySourceDisplayName ?? '').trim() ? 1 : 0);
    return {
      kind: 'development',
      id: item.id,
      title,
      summary: truncateShareDescription(summaryRaw),
      bodySummary: truncateShareDescription(summaryRaw, 800),
      whyItMatters: truncateShareDescription(whyItMatters, 500),
      monitorId,
      monitorTitle: monitorTitle.trim() || '专题',
      coverImageUrl: cover || null,
      isOfficial: Boolean(doc.isOfficial),
      sharePath: developmentSharePath(item.id),
      openPath: developmentOpenPath(monitorId, item.id),
      sourceCount,
      evidenceTitles,
    };
  }

  /** Enable email alerts: requires verified email; disable does not validate. */
  private async assertCanEnableEmailAlerts(userId: string): Promise<void> {
    const user = await this.usersService.findById(userId);
    const email = String((user as { email?: string } | null)?.email ?? '').trim();
    if (!email) {
      throw new BadRequestException('email_required');
    }
  }

  /**
   * Sole write path for user-owned monitors.
   * Official promote / subscription does not use this path.
   */
  async createOwned(
    userId: string,
    fields: Record<string, unknown>,
  ): Promise<MonitorDocument> {
    if (!Types.ObjectId.isValid(userId)) {
      throw new BadRequestException('invalid_user_id');
    }
    return this.monitorModel.create({
      ...fields,
      userId: new Types.ObjectId(userId),
      deletedAt: null,
    });
  }

  private platform() {
    return this.systemSettings.getCached();
  }

  private defaultRecentHours(): number {
    return this.platform().monitor.defaultRecentHours;
  }

  private defaultMinCosine(): number {
    return this.platform().monitor.defaultMinCosine;
  }

  private serializeMonitor(doc: MonitorDocument | Record<string, unknown>): MonitorPublic {
    return serializeMonitorPublic(doc, this.defaultMinCosine());
  }

  private normalizeBindingsForSourceIds(
    sourceIds: string[],
    rawBindings?: unknown,
  ): NormalizedMonitorSourceBinding[] {
    const allowed = new Set(sourceIds);
    const byId = new Map<string, { role: MonitorSourceRole; feedStrictness?: unknown }>();
    if (Array.isArray(rawBindings)) {
      for (const row of rawBindings as Array<{
        sourceId?: unknown;
        role?: unknown;
        feedStrictness?: unknown;
      }>) {
        const sourceId = normalizeLlmSourceObjectId(row?.sourceId) ?? '';
        if (!sourceId || !allowed.has(sourceId) || byId.has(sourceId)) continue;
        byId.set(sourceId, { role: normalizeMonitorSourceRole(row?.role), feedStrictness: row?.feedStrictness });
      }
    }
    return sourceIds.map((sourceId) => {
      const row = byId.get(sourceId);
      const role = row?.role ?? MONITOR_SOURCE_ROLE.Reference;
      return {
        sourceId,
        role,
        feedStrictness: normalizeFeedStrictness(row?.feedStrictness, role),
      };
    });
  }

  private async loadSourcesForPrimaryInference(
    sourceIds: string[],
  ): Promise<PrimarySubjectInferenceSource[]> {
    const oids = sourceIds
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));
    if (!oids.length) return [];
    const rows = await this.sourceModel
      .find({ _id: { $in: oids } })
      .select({ kind: 1, displayName: 1, note: 1, social: 1, web: 1, rss: 1 })
      .lean()
      .exec();
    return rows.map((row) => {
      const social = row.social as { screenName?: string } | null | undefined;
      const web = row.web as { url?: string } | null | undefined;
      const rss = row.rss as { feedUrl?: string; siteUrl?: string } | null | undefined;
      const url = String(web?.url || rss?.siteUrl || rss?.feedUrl || '').trim();
      return {
        id: String(row._id),
        kind: String(row.kind ?? ''),
        displayName: String(row.displayName ?? ''),
        screenName: social?.screenName,
        url: url || undefined,
        note: String(row.note ?? '').trim() || undefined,
      };
    });
  }

  private async loadCoverageSourceMeta(sourceIds: string[]): Promise<CoverageEvalSourceMeta[]> {
    const oids = sourceIds
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));
    if (!oids.length) return [];
    const rows = await this.sourceModel
      .find({ _id: { $in: oids } })
      .select({ displayName: 1, note: 1, web: 1, rss: 1 })
      .lean()
      .exec();
    return rows.map((row) => {
      const web = row.web as { url?: string; mode?: string } | null | undefined;
      const rss = row.rss as { feedUrl?: string; siteUrl?: string } | null | undefined;
      const url = String(web?.url || rss?.siteUrl || rss?.feedUrl || '').trim();
      return {
        id: String(row._id),
        displayName: String(row.displayName ?? ''),
        url: url || undefined,
        note: String(row.note ?? '').trim() || undefined,
        webMode: web?.mode ? String(web.mode) : undefined,
      };
    });
  }

  /** Demote help-center weak pages from primary to reference; error code when all weak for bind rejection. */
  private demoteWeakPrimaryBindings(
    bindings: Array<{
      sourceId: string;
      role: string;
      feedStrictness?: string;
    }>,
    metaById: Map<string, CoverageEvalSourceMeta>,
  ): {
    bindings: Array<{
      sourceId: string;
      role: (typeof MONITOR_SOURCE_ROLE)[keyof typeof MONITOR_SOURCE_ROLE];
      feedStrictness?: (typeof MONITOR_FEED_STRICTNESS)[keyof typeof MONITOR_FEED_STRICTNESS];
    }>;
    demotedIds: string[];
  } {
    const demotedIds: string[] = [];
    const next = bindings.map((binding) => {
      const role = String(binding.role || '');
      if (!role.startsWith('primary')) {
        return {
          sourceId: binding.sourceId,
          role: normalizeMonitorSourceRole(binding.role),
          feedStrictness: binding.feedStrictness as
            | (typeof MONITOR_FEED_STRICTNESS)[keyof typeof MONITOR_FEED_STRICTNESS]
            | undefined,
        };
      }
      const meta = metaById.get(binding.sourceId);
      const weak =
        meta &&
        (String(meta.webMode || '') === 'sitemap' ||
          isWeakPrimaryCandidate({
            displayName: meta.displayName,
            url: meta.url,
            note: meta.note,
          }));
      if (!weak) {
        return {
          sourceId: binding.sourceId,
          role: normalizeMonitorSourceRole(binding.role),
          feedStrictness: binding.feedStrictness as
            | (typeof MONITOR_FEED_STRICTNESS)[keyof typeof MONITOR_FEED_STRICTNESS]
            | undefined,
        };
      }
      demotedIds.push(binding.sourceId);
      return {
        sourceId: binding.sourceId,
        role: MONITOR_SOURCE_ROLE.Reference,
        feedStrictness: MONITOR_FEED_STRICTNESS.Filtered,
      };
    });
    return { bindings: next, demotedIds };
  }

  async syncSourceCoverageHints(
    monitorId: string,
    status: MonitorSourceCoverageStatus,
  ): Promise<void> {
    if (!Types.ObjectId.isValid(monitorId)) return;
    const oid = new Types.ObjectId(monitorId);
    if (status === 'ready') {
      await this.monitorModel
        .updateOne(
          { _id: oid, ...notDeletedFilter() },
          {
            $set: { sourceCoverageStatus: status },
            $pull: { createHints: 'coverage_weak' satisfies MonitorCreateHint },
          },
        )
        .exec();
      return;
    }
    await this.monitorModel
      .updateOne(
        { _id: oid, ...notDeletedFilter() },
        {
          $set: { sourceCoverageStatus: status },
          $addToSet: { createHints: 'coverage_weak' satisfies MonitorCreateHint },
        },
      )
      .exec();
  }

  private async loadOwnedMonitor(monitorId: string, userId: string): Promise<MonitorDocument> {
    if (!Types.ObjectId.isValid(monitorId)) throw new NotFoundException('monitor_not_found');
    const oid = new Types.ObjectId(monitorId);
    const uid = new Types.ObjectId(userId);
    const doc = await this.monitorModel
      .findOne({ _id: oid, userId: uid, deletedAt: null })
      .exec();
    if (!doc) throw new NotFoundException('monitor_not_found');
    return doc;
  }

  /**
   * Read auth: any non-soft-deleted monitor (privacy tier A: link holder may read).
   * Writes still use loadOwnedMonitor; official monitor writes throw OFFICIAL_MONITOR_FORK_REQUIRED.
   * userId only for caller owner checks; this method does not filter by owner.
   */
  private async loadReadableMonitor(
    monitorId: string,
    _userId?: string | null,
  ): Promise<MonitorDocument> {
    if (!Types.ObjectId.isValid(monitorId)) throw new NotFoundException('monitor_not_found');
    const oid = new Types.ObjectId(monitorId);
    const doc = await this.monitorModel.findOne({ _id: oid, deletedAt: null }).exec();
    if (!doc) throw new NotFoundException('monitor_not_found');
    return doc;
  }

  async assertReadable(monitorId: string, userId?: string | null): Promise<void> {
    await this.loadReadableMonitor(monitorId, userId);
  }

  /**
   * Readable + intel-ready in one DB round-trip (avoid duplicate loads from assertReadable + assertIntelligenceReady).
   */
  async assertReadableIntelligenceReady(
    monitorId: string,
    userId?: string | null,
  ): Promise<void> {
    const doc = await this.loadReadableMonitor(monitorId, userId);
    if (String(doc.createStatus ?? 'ready') !== 'ready') {
      throw new ForbiddenException('monitor_intelligence_not_ready');
    }
  }

  /** Guide fork when user attempts write on official monitor */
  private assertWritableOrForkRequired(monitor: MonitorDocument, userId: string): void {
    if (Boolean(monitor.isOfficial) && String(monitor.userId) !== userId) {
      throw new ForbiddenException('OFFICIAL_MONITOR_FORK_REQUIRED');
    }
  }

  /**
   * Same readable set as listForUser: owned ∪ subscribed official (incl. paused), deletedAt null.
   * Count only for topic gate and "mine" counts; avoids 90-day list metrics fetch.
   */
  async hasReadableForUser(userId: string): Promise<HasReadableMonitorsPublic> {
    const uid = new Types.ObjectId(userId);
    const [ownedCount, subIds] = await Promise.all([
      this.monitorModel.countDocuments({ userId: uid, deletedAt: null }).exec(),
      this.subscriptions.listMonitorIdsByUser(userId),
    ]);
    const subscribedIds = subIds
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));
    const subscribedCount = subscribedIds.length
      ? await this.monitorModel
          .countDocuments({
            _id: { $in: subscribedIds },
            isOfficial: true,
            deletedAt: null,
            userId: { $ne: uid },
          })
          .exec()
      : 0;
    const count = ownedCount + subscribedCount;
    const hasMonitors = count > 0;
    this.logger.debug(
      `monitor_has_readable userId=${userId} hasMonitors=${hasMonitors} count=${count} owned=${ownedCount} subscribed=${subscribedCount}`,
    );
    return { hasMonitors, count };
  }

  /**
   * Monitor list: each row includes lightweight aggregates in intel time window (heat, 24h delta, 7d trend, etc.),
   * for monitor cards / home overview (GET /monitors).
   * Owned ∪ subscribed official (paused official still shown as paused).
   */
  async listForUser(
    userId: string,
    recentHours?: number,
    includePreview = false,
  ): Promise<MonitorListItemPublic[]> {
    const uid = new Types.ObjectId(userId);
    const rh = recentHours ?? this.defaultRecentHours();
    const ownedDocs = await this.monitorModel
      .find({ userId: uid, deletedAt: null })
      .exec();
    const subs = await this.subscriptions.listByUser(userId);
    const subByMonitor = new Map(subs.map((s) => [s.monitorId, s]));
    const subscribedIds = subs
      .map((s) => s.monitorId)
      .filter((id) => Types.ObjectId.isValid(id) && !ownedDocs.some((d) => String(d._id) === id))
      .map((id) => new Types.ObjectId(id));
    const subscribedDocs = subscribedIds.length
      ? await this.monitorModel
          .find({
            _id: { $in: subscribedIds },
            isOfficial: true,
            deletedAt: null,
          })
          .exec()
      : [];

    type Row = {
      doc: MonitorDocument;
      subscribedAt: Date | null;
      muted: boolean | null;
      pushOnDevelopmentUpdate: boolean | null;
      emailOnDevelopmentUpdate: boolean | null;
      sortAt: number;
    };
    const rows: Row[] = [
      ...ownedDocs.map((doc) => ({
        doc,
        subscribedAt: null as Date | null,
        muted: null as boolean | null,
        pushOnDevelopmentUpdate: null as boolean | null,
        emailOnDevelopmentUpdate: null as boolean | null,
        sortAt: (doc as { createdAt?: Date }).createdAt?.getTime() ?? 0,
      })),
      ...subscribedDocs.map((doc) => {
        const sub = subByMonitor.get(String(doc._id));
        const subscribedAt = sub?.createdAt ?? null;
        return {
          doc,
          subscribedAt,
          muted: sub?.muted ?? false,
          pushOnDevelopmentUpdate: sub?.pushOnDevelopmentUpdate ?? false,
          emailOnDevelopmentUpdate: sub?.emailOnDevelopmentUpdate ?? false,
          sortAt: subscribedAt?.getTime() ?? 0,
        };
      }),
    ];
    rows.sort((a, b) => b.sortAt - a.sortAt);

    const viewerTz = await this.userPreferences.getTimeZoneOrDefault(userId);
    const viewerLocale = await this.userPreferences.getLocaleOrDefault(userId);
    const cards = await Promise.all(
      rows.map((r) => this.buildOverviewCard(r.doc, rh, viewerTz, includePreview)),
    );
    const previewByMonitorId = includePreview
      ? await this.buildListPreviews(
          userId,
          viewerLocale,
          rows.map((r) => String(r.doc._id)),
          rh,
          cards.map((c) => c.latestAlertQuote),
        )
      : null;
    const serialized = rows.map((r) => this.serializeMonitor(r.doc));
    this.logger.debug(
      `monitor_list_for_user userId=${userId} recentHours=${rh} includePreview=${includePreview} owned=${ownedDocs.length} subscribed=${subscribedDocs.length}`,
    );
    return rows.map((r, i) => {
      const m = serialized[i];
      if (m.isOfficial) {
        m.title = resolveMonitorTitleI18n(
          (r.doc as { titleI18n?: unknown }).titleI18n as never,
          viewerLocale,
          m.title,
        );
        m.description = resolveMonitorDescriptionI18n(
          (r.doc as { descriptionI18n?: unknown }).descriptionI18n as never,
          viewerLocale,
          m.description,
        );
      }
      const c = cards[i];
      const id = String(r.doc._id);
      return {
        ...m,
        subscribedAt: r.subscribedAt ? r.subscribedAt.toISOString() : null,
        subscriptionMuted: r.muted,
        subscriptionPushOnDevelopmentUpdate: r.pushOnDevelopmentUpdate,
        subscriptionEmailOnDevelopmentUpdate: r.emailOnDevelopmentUpdate,
        createStatus: String(r.doc.createStatus ?? 'ready'),
        createStep: String(r.doc.createStep ?? 'done'),
        baselineStatus: normalizeMonitorBaselineStatus(
          (r.doc as { baselineStatus?: unknown }).baselineStatus,
          String(r.doc.createStatus ?? 'ready'),
        ),
        createHints: normalizeMonitorCreateHints((r.doc as { createHints?: unknown }).createHints),
        metrics: {
          heatIndex: c.heatIndex,
          newLast24h: c.newLast24h,
          lastActivityAt: c.lastActivityAt,
          trend: c.trend,
        },
        ...(previewByMonitorId
          ? { preview: previewByMonitorId.get(id) ?? { development: null, alertQuote: null } }
          : {}),
      };
    });
  }

  /**
   * Recommend tab: all ready official monitor metadata + whether current user subscribed.
   * When userId empty, skip subscription query; subscribed always false.
   */
  async listOfficialReadyMetaForViewer(
    userId?: string | null,
    viewerLocale?: SupportedLocale,
  ): Promise<
    {
      id: string;
      title: string;
      coverImageUrl: string | null;
      subscribed: boolean;
    }[]
  > {
    const uid = String(userId ?? '').trim();
    const locale =
      viewerLocale ??
      (uid
        ? await this.userPreferences.getLocaleOrDefault(uid)
        : resolveAppDefaultLocale(this.platform().app.defaultLocale));
    const rows = await this.loadOfficialReadyMetaCached(locale);
    if (!rows.length) return [];
    let subSet = new Set<string>();
    if (uid) {
      const subIds = await this.subscriptions.listMonitorIdsByUser(uid);
      subSet = new Set(subIds.map((id) => String(id)));
    }
    return rows.map((d) => {
      const owned = Boolean(uid) && d.ownerUserId === uid;
      return {
        id: d.id,
        title: d.title,
        coverImageUrl: d.coverImageUrl,
        subscribed: owned || subSet.has(d.id),
      };
    });
  }

  private async loadOfficialReadyMetaCached(
    locale: SupportedLocale,
  ): Promise<OfficialReadyMetaCachedRow[]> {
    const cacheKey = locale;
    const hit = this.officialReadyMetaCache.get(cacheKey);
    const now = Date.now();
    if (hit && hit.expiresAt > now) return hit.rows;

    const docs = await this.monitorModel
      .find({
        isOfficial: true,
        deletedAt: null,
        pausedAt: null,
        createStatus: 'ready',
      })
      .select({
        _id: 1,
        title: 1,
        titleI18n: 1,
        coverImageUrl: 1,
        userId: 1,
      })
      .lean()
      .exec();
    const rows: OfficialReadyMetaCachedRow[] = docs.map((d) => {
      const fallback = String((d as { title?: unknown }).title ?? '');
      return {
        id: String(d._id),
        title: resolveMonitorTitleI18n(
          (d as { titleI18n?: unknown }).titleI18n as never,
          locale,
          fallback,
        ),
        coverImageUrl:
          String((d as { coverImageUrl?: unknown }).coverImageUrl ?? '').trim() || null,
        ownerUserId: String((d as { userId?: unknown }).userId ?? ''),
      };
    });
    this.officialReadyMetaCache.set(cacheKey, {
      expiresAt: now + OFFICIAL_READY_META_CACHE_TTL_MS,
      rows,
    });
    return rows;
  }

  /**
   * Home-feed title resolution: same readable set as listForUser
   * (owned + subscribed official, deletedAt null), without overview metrics.
   */
  async listReadableMetaForUser(userId: string): Promise<
    {
      id: string;
      title: string;
      coverImageUrl: string | null;
      sourceIds: string[];
      sourceCount: number;
      createStatus: string;
      productStatus: string;
      baselineStatus: string;
    }[]
  > {
    const uid = new Types.ObjectId(userId);
    const metaSelect = {
      _id: 1,
      title: 1,
      titleI18n: 1,
      isOfficial: 1,
      sourceIds: 1,
      createStatus: 1,
      productStatus: 1,
      baselineStatus: 1,
      coverImageUrl: 1,
      userId: 1,
    };
    const ownedDocs = await this.monitorModel
      .find({ userId: uid, deletedAt: null })
      .select(metaSelect)
      .lean()
      .exec();
    const subs = await this.subscriptions.listByUser(userId);
    const ownedIdSet = new Set(ownedDocs.map((d) => String(d._id)));
    const subscribedIds = subs
      .map((s) => s.monitorId)
      .filter((id) => Types.ObjectId.isValid(id) && !ownedIdSet.has(id))
      .map((id) => new Types.ObjectId(id));
    const subscribedDocs = subscribedIds.length
      ? await this.monitorModel
          .find({
            _id: { $in: subscribedIds },
            isOfficial: true,
            deletedAt: null,
          })
          .select(metaSelect)
          .lean()
          .exec()
      : [];
    const viewerLocale = await this.userPreferences.getLocaleOrDefault(userId);
    const rows = [...ownedDocs, ...subscribedDocs];
    this.logger.debug(
      `monitor_list_readable_meta userId=${userId} owned=${ownedDocs.length} subscribed=${subscribedDocs.length}`,
    );
    return rows.map((d) => {
      const fallback = String((d as { title?: unknown }).title ?? '');
      const isOfficial = Boolean((d as { isOfficial?: unknown }).isOfficial);
      const title = isOfficial
        ? resolveMonitorTitleI18n(
            (d as { titleI18n?: unknown }).titleI18n as never,
            viewerLocale,
            fallback,
          )
        : fallback;
      const sourceIdsRaw = (d as { sourceIds?: unknown }).sourceIds;
      const sourceIds = Array.isArray(sourceIdsRaw)
        ? sourceIdsRaw.map((id) => String(id)).filter((id) => Types.ObjectId.isValid(id))
        : [];
      const createStatus = String((d as { createStatus?: unknown }).createStatus ?? 'ready');
      return {
        id: String((d as { _id: unknown })._id),
        title,
        coverImageUrl: String((d as { coverImageUrl?: unknown }).coverImageUrl ?? '').trim() || null,
        sourceIds,
        sourceCount: sourceIds.length,
        createStatus,
        productStatus: String((d as { productStatus?: unknown }).productStatus ?? 'watching'),
        baselineStatus: normalizeMonitorBaselineStatus(
          (d as { baselineStatus?: unknown }).baselineStatus,
          createStatus,
        ),
      };
    });
  }

  /** Monitor header patrol pulse: source success/poll times ∪ recent gate decisions + 24h drop stats */
  async buildPatrolPulse(monitorId: string, sourceIds: string[]): Promise<PatrolPulsePublic> {
    const ids = sourceIds.filter((id) => Types.ObjectId.isValid(id));
    const sourceCount = ids.length;
    if (!Types.ObjectId.isValid(monitorId)) return emptyPatrolPulse(sourceCount);

    const [sourceLast, gateLast, stats] = await Promise.all([
      this.maxSourcePatrolAt(ids),
      this.gateDecisions.latestCreatedAtForMonitors([monitorId]),
      this.gateDecisions.countByAction(monitorId, PATROL_STATS_RECENT_HOURS),
    ]);
    return buildPatrolPulsePublic({
      sourceCount,
      lastPatrolAt: maxDate([sourceLast, gateLast]),
      dropCount: stats.drop,
      reviewedCount: stats.total,
    });
  }

  /**
   * Home follow empty-state watch report: aggregate pulse over readable monitors.
   * Returns null when no readable monitors.
   */
  async buildDutyReportForMonitors(
    monitors: Array<{ id: string; sourceIds: string[]; sourceCount: number }>,
  ): Promise<PatrolDutyReportPublic | null> {
    if (!monitors.length) return null;
    const monitorIds = monitors.map((m) => m.id).filter((id) => Types.ObjectId.isValid(id));
    const sourceIdSet = new Set<string>();
    let sourceCountSum = 0;
    for (const m of monitors) {
      sourceCountSum += m.sourceCount;
      for (const sid of m.sourceIds) {
        if (Types.ObjectId.isValid(sid)) sourceIdSet.add(sid);
      }
    }
    const sourceIds = [...sourceIdSet];
    const [sourceLast, gateLast, stats] = await Promise.all([
      this.maxSourcePatrolAt(sourceIds),
      this.gateDecisions.latestCreatedAtForMonitors(monitorIds),
      this.gateDecisions.countByActionForMonitors(monitorIds, PATROL_STATS_RECENT_HOURS),
    ]);
    const pulse = buildPatrolPulsePublic({
      sourceCount: sourceCountSum,
      lastPatrolAt: maxDate([sourceLast, gateLast]),
      dropCount: stats.drop,
      reviewedCount: stats.total,
    });
    return {
      lastPatrolAt: pulse.lastPatrolAt,
      monitorCount: monitors.length,
      sourceCount: pulse.sourceCount,
      dropCount: pulse.dropCount,
      reviewedCount: pulse.reviewedCount,
      showFilterLine: pulse.showFilterLine,
    };
  }

  private async maxSourcePatrolAt(sourceIds: string[]): Promise<Date | null> {
    const ids = sourceIds.filter((id) => Types.ObjectId.isValid(id));
    if (!ids.length) return null;
    const docs = await this.sourceModel
      .find({
        _id: { $in: ids.map((id) => new Types.ObjectId(id)) },
        $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }],
      })
      .select({ kind: 1, lastPolledAt: 1, 'social.lastSuccessAt': 1, 'web.lastSuccessAt': 1 })
      .lean()
      .exec();
    return maxDate(docs.map((d) => sourcePatrolAt(d as never)));
  }

  async getCreateStatus(
    monitorId: string,
    userId?: string | null,
  ): Promise<MonitorCreateStatusPublic> {
    // Same as getOne: any non-deleted monitor readable (do not filter by owner userId)
    const doc = await this.loadReadableMonitor(monitorId, userId);
    const cs = String(doc.createStatus ?? 'ready');
    const createStatus =
      cs === 'processing' || cs === 'ready' || cs === 'failed' ? cs : 'ready';
    const stepRaw = String(doc.createStep ?? 'done');
    const createStep = MONITOR_CREATE_STEPS.includes(stepRaw as MonitorCreateStep)
      ? (stepRaw as MonitorCreateStep)
      : 'done';
    const err = String(doc.createError ?? '').trim();
    const sourceCoverageStatus = normalizeSourceCoverageStatusValue(
      doc.sourceCoverageStatus,
      (doc.sourceIds ?? []).length,
    );
    return {
      monitorId: String(doc._id),
      createStatus,
      createStep,
      createError: err || null,
      sourceCoverageStatus,
      baselineStatus: normalizeMonitorBaselineStatus(doc.baselineStatus, createStatus),
      createHints: normalizeMonitorCreateHints(doc.createHints),
      productStatus: doc.productStatus ?? 'watching',
    };
  }

  async setCreateStep(monitorId: string, step: MonitorCreateStep): Promise<void> {
    if (!Types.ObjectId.isValid(monitorId)) return;
    await this.monitorModel
      .updateOne(
        { _id: new Types.ObjectId(monitorId), ...notDeletedFilter() },
        { $set: { createStep: step } },
      )
      .exec();
  }

  async markMonitorReady(monitorId: string): Promise<void> {
    await this.markMonitorReadyWithCoverage(monitorId, undefined);
  }

  async markMonitorReadyWithCoverage(
    monitorId: string,
    sourceCoverageStatus?: MonitorSourceCoverageStatus,
    baselineStatus?: MonitorBaselineStatus,
  ): Promise<void> {
    if (!Types.ObjectId.isValid(monitorId)) return;
    const $set: Record<string, unknown> = {
      createStatus: 'ready',
      createStep: 'done',
      createError: '',
      baselineStatus: baselineStatus ?? 'ready',
    };
    if (sourceCoverageStatus) {
      $set.sourceCoverageStatus = sourceCoverageStatus;
    }
    // Cold start found enough evidence: create-phase topic_may_be_narrow hint no longer applies
    const update: Record<string, unknown> =
      $set.baselineStatus === 'ready'
        ? { $set, $pull: { createHints: 'topic_may_be_narrow' satisfies MonitorCreateHint } }
        : { $set };
    await this.monitorModel
      .updateOne({ _id: new Types.ObjectId(monitorId), ...notDeletedFilter() }, update)
      .exec();
  }

  async markBootstrapFailed(monitorId: string, code: string): Promise<void> {
    if (!Types.ObjectId.isValid(monitorId)) return;
    await this.monitorModel
      .updateOne(
        { _id: new Types.ObjectId(monitorId), ...notDeletedFilter() },
        {
          $set: {
            createStatus: 'failed',
            createStep: 'done',
            createError: code.slice(0, 500),
            baselineStatus: 'pending',
            productStatus: 'failed',
          },
        },
      )
      .exec();
  }

  private async monitorDeletedSkipIfNeeded(monitorId: string): Promise<Record<string, unknown> | null> {
    if (!Types.ObjectId.isValid(monitorId)) return MONITOR_DELETED_SKIP;
    const doc = await this.monitorModel.findById(monitorId).select({ deletedAt: 1 }).lean().exec();
    return isMonitorDeleted(doc) ? MONITOR_DELETED_SKIP : null;
  }

  async assertIntelligenceReady(monitorId: string, userId: string): Promise<void> {
    const doc = await this.loadReadableMonitor(monitorId, userId);
    if (String(doc.createStatus ?? 'ready') !== 'ready') {
      throw new ForbiddenException('monitor_intelligence_not_ready');
    }
  }

  private extractHttpExceptionMessage(e: HttpException): string {
    const res = e.getResponse();
    if (typeof res === 'string') return res;
    if (res && typeof res === 'object' && 'message' in res) {
      const msg = (res as { message: unknown }).message;
      if (typeof msg === 'string') return msg;
      if (Array.isArray(msg) && msg.length) return String(msg[0]);
    }
    return e.message || 'monitor_create_failed';
  }

  private async markCreateFailed(monitorId: string, message: string): Promise<void> {
    if (!Types.ObjectId.isValid(monitorId)) return;
    const err = message.slice(0, 500);
    const softDelete = err === 'topic_not_meaningful';
    const filter: Record<string, unknown> = softDelete
      ? { _id: new Types.ObjectId(monitorId) }
      : { _id: new Types.ObjectId(monitorId), ...notDeletedFilter() };
    await this.monitorModel
      .updateOne(filter, {
        $set: {
          createStatus: 'failed',
          createStep: 'done',
          createError: err,
          baselineStatus: 'pending',
          productStatus: 'failed',
          ...(softDelete ? { deletedAt: new Date() } : {}),
        },
      })
      .exec();
  }

  async getOne(
    monitorId: string,
    userId?: string | null,
    viewerLocale?: SupportedLocale,
  ): Promise<
    MonitorPublic & {
      createStatus: string;
      createStep: string;
      baselineStatus: MonitorBaselineStatus;
      createHints: MonitorCreateHint[];
      boundSources: MonitorBoundSourceChip[];
      patrolPulse: PatrolPulsePublic;
    }
  > {
    const doc = await this.loadReadableMonitor(monitorId, userId);
    const uid = String(userId ?? '').trim();
    this.logger.debug(`monitor_get_one monitorId=${monitorId} userId=${uid || 'guest'}`);
    const createStatus = String(doc.createStatus ?? 'ready');
    const isOwner = Boolean(uid) && String(doc.userId) === uid;
    let pub = this.serializeMonitor(doc);
    pub.isOwner = isOwner;
    const locale =
      viewerLocale ??
      (uid
        ? await this.userPreferences.getLocaleOrDefault(uid)
        : resolveAppDefaultLocale(this.platform().app.defaultLocale));
    if (pub.isOfficial) {
      pub.title = resolveMonitorTitleI18n(
        (doc as { titleI18n?: unknown }).titleI18n as never,
        locale,
        pub.title,
      );
      pub.description = resolveMonitorDescriptionI18n(
        (doc as { descriptionI18n?: unknown }).descriptionI18n as never,
        locale,
        pub.description,
      );
      if (uid) {
        const sub = await this.subscriptions.getSubscription(monitorId, uid);
        pub.subscribedAt = sub?.createdAt ? sub.createdAt.toISOString() : null;
        pub.subscriptionMuted = sub?.muted ?? null;
        pub.subscriptionPushOnDevelopmentUpdate = sub?.pushOnDevelopmentUpdate ?? null;
        pub.subscriptionEmailOnDevelopmentUpdate = sub?.emailOnDevelopmentUpdate ?? null;
      } else {
        pub.subscribedAt = null;
        pub.subscriptionMuted = null;
        pub.subscriptionPushOnDevelopmentUpdate = null;
        pub.subscriptionEmailOnDevelopmentUpdate = null;
      }
    }
    if (!isOwner) {
      pub = redactMonitorForNonOwner(pub);
    }
    const [boundSources, patrolPulse] = await Promise.all([
      this.loadBoundSourceChips(pub.sourceIds),
      this.buildPatrolPulse(monitorId, pub.sourceIds),
    ]);
    return {
      ...pub,
      createStatus,
      createStep: String(doc.createStep ?? 'done'),
      baselineStatus: normalizeMonitorBaselineStatus(doc.baselineStatus, createStatus),
      createHints: normalizeMonitorCreateHints(doc.createHints),
      boundSources,
      patrolPulse,
    };
  }

  /** Monitor detail header: names, kinds, and open URLs in bind order (single fetch). */
  private async loadBoundSourceChips(sourceIds: string[]): Promise<MonitorBoundSourceChip[]> {
    const ids = [...new Set(sourceIds.filter((id) => Types.ObjectId.isValid(id)))];
    if (!ids.length) return [];
    const docs = await this.sourceModel
      .find({
        _id: { $in: ids.map((id) => new Types.ObjectId(id)) },
        $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }],
      })
      .select({
        displayName: 1,
        kind: 1,
        note: 1,
        avatarKey: 1,
        'sourceProfile.summary': 1,
        'rss.siteUrl': 1,
        'rss.feedUrl': 1,
        'social.profileUrl': 1,
        'social.screenName': 1,
        'social.platform': 1,
        'social.bio': 1,
        'web.url': 1,
      })
      .lean()
      .exec();
    return boundSourceChipsFromDocs(sourceIds, docs, (key) =>
      key && this.storage.isEnabled() ? this.storage.publicUrl(key) : null,
    );
  }

  async assertOwned(monitorId: string, userId: string): Promise<void> {
    await this.loadOwnedMonitor(monitorId, userId);
  }

  async getOwnedDocument(monitorId: string, userId: string): Promise<MonitorDocument> {
    return this.loadOwnedMonitor(monitorId, userId);
  }

  private parseStringList(raw: unknown, max: number): string[] {
    if (!Array.isArray(raw)) return [];
    const out: string[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < raw.length && out.length < max; i++) {
      const s = String(raw[i] ?? '').trim();
      if (!s || seen.has(s)) continue;
      seen.add(s);
      out.push(s.slice(0, 64));
    }
    return out;
  }

  private minSimFromMonitor(monitor: MonitorDocument): number {
    const rawMin = monitor.minCosine;
    return typeof rawMin === 'number' && Number.isFinite(rawMin) ? Math.min(1, Math.max(0, rawMin)) : this.defaultMinCosine();
  }

  private async buildOverviewCard(
    monitor: MonitorDocument,
    recentHours: number,
    viewerTimeZone: string,
    includePreview = false,
  ): Promise<MonitorOverviewCardPublic & { latestAlertQuote: string | null }> {
    const monitorId = String(monitor._id);
    const nowMs = Date.now();
    const periodStartMs = nowMs - recentHours * 3600000;
    const sourceIds = (monitor.sourceIds ?? []).map((x) => String(x));
    const ownerUserId = String(monitor.userId);
    const [alerts, developmentCount, developmentActivityMs] = await Promise.all([
      this.alertMetrics.listAlertsInWindow(monitorId, periodStartMs, nowMs, ownerUserId),
      this.alertMetrics.countDevelopmentsInWindow(monitorId, recentHours),
      this.alertMetrics.latestDevelopmentActivityMs(monitorId, periodStartMs, nowMs),
    ]);
    const metrics = this.alertMetrics.computeMetricsFromAlerts(
      alerts,
      viewerTimeZone,
      sourceIds.length,
      nowMs,
      developmentCount,
      developmentActivityMs,
    );
    return {
      monitorId,
      heatIndex: metrics.heatIndex,
      newLast24h: metrics.newLast24h,
      lastActivityAt: metrics.lastActivityAt,
      trend: metrics.trend.length > 0 ? metrics.trend : emptySevenDayTrend(viewerTimeZone),
      latestAlertQuote: includePreview ? alertDisplayQuoteFromDoc(alerts[0]) : null,
    };
  }

  private async buildListPreviews(
    userId: string,
    locale: string,
    monitorIds: string[],
    recentHours: number,
    alertQuotes: Array<string | null>,
  ): Promise<Map<string, MonitorListPreviewPublic>> {
    const latestByMonitor = await this.developments.listLatestPerMonitor(monitorIds, recentHours);
    const rawItems = [...latestByMonitor.values()];
    const localized = rawItems.length
      ? await this.developmentLocalization.localizeDevelopments(rawItems, locale, { userId }, {
          waitForLlm: false,
        })
      : [];
    const localizedByMonitor = new Map(localized.map((item) => [item.monitorId, item]));
    const out = new Map<string, MonitorListPreviewPublic>();
    for (let i = 0; i < monitorIds.length; i++) {
      const id = monitorIds[i];
      const item = localizedByMonitor.get(id) ?? latestByMonitor.get(id) ?? null;
      out.set(id, {
        development: item ? toListDevelopmentPreview(item) : null,
        alertQuote: alertQuotes[i] ?? null,
      });
    }
    return out;
  }

  /** Sync latest sourceIds/minCosine from Mongo to Qdrant monitor point payload (vector unchanged) */
  private async syncMonitorVectorPayload(monitor: MonitorDocument): Promise<void> {
    const monitorId = String(monitor._id);
    let vec = await this.vectorStore.getMonitorVector(monitorId);
    if (!vec?.length) {
      const tuning = await this.monitorTuning.getEffectiveForMonitor(monitorId);
      const monitorForMatch =
        typeof (monitor as unknown as { toObject?: () => Record<string, unknown> })?.toObject === 'function'
          ? (monitor as unknown as { toObject: () => Record<string, unknown> }).toObject()
          : (monitor as unknown as Record<string, unknown>);
      const emb = await this.embeddings.embedBatch(
        [buildMonitorMatchText({ ...monitorForMatch, tuning: tuning.vectorTuning })],
        {
          textType: EMBEDDING_TEXT_TYPE.Query,
          instruct: MONITOR_RETRIEVAL_INSTRUCT,
        },
      );
      vec = emb[0];
      if (!vec?.length) {
        this.logger.warn(`monitor_sync_vector_skip monitorId=${monitorId} reason=embed_failed`);
        return;
      }
    }
    await this.pipeline.upsertMonitorPoint(monitor, vec);
  }

  private sourceIdsChanged(prevIds: string[], nextIds: string[]): boolean {
    if (prevIds.length !== nextIds.length) return true;
    const next = new Set(nextIds);
    return prevIds.some((id) => !next.has(id));
  }

  private sourceBindingsChanged(
    prevBindings: NormalizedMonitorSourceBinding[],
    nextBindings: NormalizedMonitorSourceBinding[],
  ): boolean {
    if (prevBindings.length !== nextBindings.length) return true;
    const prevById = new Map(
      prevBindings.map((binding) => [
        binding.sourceId,
        `${binding.role}:${binding.feedStrictness}`,
      ]),
    );
    return nextBindings.some(
      (binding) => prevById.get(binding.sourceId) !== `${binding.role}:${binding.feedStrictness}`,
    );
  }

  /**
   * Heng bind-source activation: write bindings, monitor vector, monitoredByCount.
   * Default mode=merge (union with existing bindings) so batched binds do not wipe prior rows; mode=replace replaces all.
   * Create phase only upserts monitor vector (reindex backfill=false), no historical item backfill cards;
   * recent-window developments written once via organize_baseline in conversation.
   */
  async activateBoundSources(input: {
    monitorId: string;
    userId: string;
    sourceIds: string[];
    primarySourceIds?: string[];
    mode?: ActivateBoundSourcesMode | string;
    trackMode?: string;
    notifyPolicy?: string;
    /** Coverage repair etc.: union bind sources only, do not reset baseline to pending */
    skipBaselineReset?: boolean;
  }): Promise<{
    ok: boolean;
    error?: string;
    boundSourceIds: string[];
    addedSourceIds: string[];
    mode: ActivateBoundSourcesMode;
    reindexEnqueued: boolean;
    sourceCoverageStatus?: MonitorSourceCoverageStatus;
    demotedPrimarySourceIds?: string[];
  }> {
    const empty = (
      error?: string,
      mode: ActivateBoundSourcesMode = 'merge',
    ): {
      ok: boolean;
      error?: string;
      boundSourceIds: string[];
      addedSourceIds: string[];
      mode: ActivateBoundSourcesMode;
      reindexEnqueued: boolean;
      sourceCoverageStatus?: MonitorSourceCoverageStatus;
      demotedPrimarySourceIds?: string[];
    } => ({
      ok: false,
      error,
      boundSourceIds: [],
      addedSourceIds: [],
      mode,
      reindexEnqueued: false,
    });

    const { monitorId, userId } = input;
    const mode = normalizeActivateBoundSourcesMode(input.mode);
    if (!Types.ObjectId.isValid(monitorId) || !Types.ObjectId.isValid(userId)) {
      return empty('invalid_ids', mode);
    }
    const monitor = await this.monitorModel
      .findOne({
        _id: new Types.ObjectId(monitorId),
        userId: new Types.ObjectId(userId),
        deletedAt: null,
      })
      .exec();
    if (!monitor) {
      return empty('monitor_not_found', mode);
    }

    const incomingResolved = await this.resolveValidSourceObjectIds(input.sourceIds);
    if (!incomingResolved.length) {
      return empty('sources_not_found', mode);
    }

    const prevIds = (monitor.sourceIds ?? []).map((id) => String(id));
    const prevEnabledIds =
      mode === 'merge' ? await this.filterEnabledSourceIds(prevIds) : [];
    const planned = resolveActivateSourceIds({
      mode,
      previousIds: prevEnabledIds,
      incomingIds: incomingResolved.map((id) => String(id)),
    });
    if (planned.ok === false) {
      return empty(planned.error, mode);
    }

    const nextResolved = await this.resolveValidSourceObjectIds(planned.nextIds);
    const nextSourceIds = nextResolved.map((id) => String(id));
    if (!nextSourceIds.length) {
      return empty('sources_not_found', mode);
    }

    const trackMode = normalizeMonitorTrackMode(input.trackMode);
    const notifyPolicy = normalizeMonitorNotifyPolicy(input.notifyPolicy);
    const explicitPrimaryIds = (input.primarySourceIds ?? [])
      .map((id) => String(id).trim())
      .filter((id) => nextSourceIds.includes(id));

    const coverageMeta = await this.loadCoverageSourceMeta(nextSourceIds);
    const metaById = new Map(coverageMeta.map((m) => [m.id, m]));

    let primaryIdsForBind = explicitPrimaryIds;
    const demotedPrimarySourceIds: string[] = [];
    if (explicitPrimaryIds.length) {
      const strongPrimaryIds: string[] = [];
      for (const id of explicitPrimaryIds) {
        const meta = metaById.get(id);
        const webMode = String(meta?.webMode || '');
        if (webMode === 'sitemap') {
          return empty('primary_cannot_be_sitemap', mode);
        }
        if (
          isWeakPrimaryCandidate({
            displayName: meta?.displayName,
            url: meta?.url,
            note: meta?.note,
          })
        ) {
          demotedPrimarySourceIds.push(id);
          continue;
        }
        strongPrimaryIds.push(id);
      }
      // All explicit primaries are weak pages: reject so Heng must pick qualified primary sources
      if (!strongPrimaryIds.length) {
        return empty('primary_cannot_be_weak_help', mode);
      }
      primaryIdsForBind = strongPrimaryIds;
    }

    const prevBindings = normalizeMonitorSourceBindings(monitor.sourceBindings, prevIds);
    let mergedBindings = buildActivateSourceBindings({
      nextIds: nextSourceIds,
      previousBindings: prevBindings,
      primaryIds: primaryIdsForBind,
    });
    if (mergedBindings) {
      const demoted = this.demoteWeakPrimaryBindings(mergedBindings, metaById);
      mergedBindings = demoted.bindings;
      for (const id of demoted.demotedIds) {
        if (!demotedPrimarySourceIds.includes(id)) demotedPrimarySourceIds.push(id);
      }
    }
    const addedSourceIds = planned.addedIds.filter((id) => nextSourceIds.includes(id));

    await this.applyPatchSources(
      monitor,
      {
        sourceIds: nextSourceIds,
        ...(mergedBindings ? { sourceBindings: mergedBindings } : {}),
      },
      userId,
      'owner',
      { reindexBackfill: false },
    );

    const refreshed = await this.monitorModel
      .findById(monitor._id)
      .select({ sourceIds: 1, sourceBindings: 1 })
      .lean()
      .exec();
    const boundIds = ((refreshed?.sourceIds ?? []) as unknown[])
      .map((id) => String(id))
      .filter(Boolean);
    const boundBindings = normalizeMonitorSourceBindings(
      refreshed?.sourceBindings,
      boundIds,
    );
    const sourceCoverageStatus = evaluateSourceCoverage({
      sourceCount: boundIds.length,
      bindings: boundBindings,
      sourcesMeta: coverageMeta,
    });

    if (!input.skipBaselineReset) {
      await this.monitorModel
        .updateOne(
          { _id: monitor._id },
          {
            $set: {
              trackMode,
              notifyPolicy,
              baselineStatus: 'pending',
              historySeededAt: null,
              createStatus: 'ready',
              createStep: 'backfill',
              productStatus: 'watch_pending',
            },
          },
        )
        .exec();
    } else {
      await this.monitorModel
        .updateOne(
          { _id: monitor._id },
          {
            $set: {
              ...(input.trackMode != null ? { trackMode } : {}),
              ...(input.notifyPolicy != null ? { notifyPolicy } : {}),
            },
          },
        )
        .exec();
    }
    await this.syncSourceCoverageHints(monitorId, sourceCoverageStatus);

    this.logger.log(
      `event=monitor_activate monitorId=${monitorId} mode=${mode} sources=${nextSourceIds.length} added=${addedSourceIds.length} coverage=${sourceCoverageStatus} demotedPrimary=${demotedPrimarySourceIds.length} trackMode=${trackMode} notifyPolicy=${notifyPolicy}`,
    );
    return {
      ok: true,
      boundSourceIds: nextSourceIds,
      addedSourceIds,
      mode,
      reindexEnqueued: true,
      sourceCoverageStatus,
      demotedPrimarySourceIds,
    };
  }

  /** Soft filter: keep enabled, non-deleted source ids in input order (no throw). */
  private async filterEnabledSourceIds(ids: string[]): Promise<string[]> {
    const unique = [
      ...new Set(ids.map((x) => x.trim()).filter((x) => Types.ObjectId.isValid(x))),
    ];
    if (!unique.length) return [];
    const oids = unique.map((id) => new Types.ObjectId(id));
    const found = await this.sourceModel
      .find({
        _id: { $in: oids },
        enabled: true,
        ...notDeletedFilter(),
      })
      .select({ _id: 1 })
      .lean()
      .exec();
    const foundSet = new Set(found.map((f) => String(f._id)));
    return unique.filter((id) => foundSet.has(id));
  }

  /** After create baseline: refresh baseline/product state, set historySeededAt seed window; catching_up if social sources await first fetch */
  async markBaselineAfterRematch(
    monitorId: string,
    rematch: { rematchCandidates: number; rematchEnqueued: number },
    opts?: { allowCatchup?: boolean },
  ): Promise<void> {
    if (!Types.ObjectId.isValid(monitorId)) return;
    const monitorOid = new Types.ObjectId(monitorId);
    const developmentCount = await this.developments.countForMonitor(monitorId);

    if (opts?.allowCatchup !== false) {
      const monDoc = await this.monitorModel
        .findOne({ _id: monitorOid, deletedAt: null })
        .select({ sourceIds: 1 })
        .lean()
        .exec();
      const sourceOids = ((monDoc?.sourceIds ?? []) as unknown[])
        .map((id) => String(id ?? '').trim())
        .filter((id) => Types.ObjectId.isValid(id))
        .map((id) => new Types.ObjectId(id));
      if (sourceOids.length) {
        const pendingSocial = await this.sourceModel
          .find({
            _id: { $in: sourceOids },
            enabled: true,
            kind: 'social',
            $and: [
              { $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }] },
              { $or: [{ 'social.lastSuccessAt': null }, { 'social.lastSuccessAt': { $exists: false } }] },
              { $or: [{ 'social.lastErrorAt': null }, { 'social.lastErrorAt': { $exists: false } }] },
            ],
          })
          .select({ _id: 1 })
          .lean()
          .exec();

        if (pendingSocial.length > 0) {
          const catchupIds = pendingSocial.map((s) => s._id as Types.ObjectId);
          const catchupTimeoutMs = 180_000;
          const catchupUntil = new Date(Date.now() + catchupTimeoutMs);
          await this.monitorModel
            .updateOne(
              { _id: monitorOid, deletedAt: null },
              {
                $set: {
                  baselineStatus: 'catching_up',
                  baselineCatchupSourceIds: catchupIds,
                  baselineCatchupUntil: catchupUntil,
                  createStep: 'done',
                  productStatus: developmentCount > 0 ? 'watching' : 'watch_pending',
                },
              },
            )
            .exec();
          await this.scheduler
            .enqueue({
              type: 'reindex_monitor',
              trigger: 'intel',
              dedupeKey: `reindex:catchup-timeout:${monitorId}`,
              delayMs: catchupTimeoutMs,
              payload: {
                monitorId,
                backfill: false,
                settleCatchup: true,
              },
            })
            .catch(() => undefined);
          this.logger.log(
            `event=monitor_baseline_catching_up monitorId=${monitorId} pendingSocial=${catchupIds.length} developments=${developmentCount}`,
          );
          return;
        }
      }
    }

    let baselineStatus: 'ready' | 'empty' | 'limited' = 'ready';
    if (developmentCount <= 0 && rematch.rematchCandidates <= 0) {
      baselineStatus = 'empty';
    } else if (developmentCount <= 0 && rematch.rematchEnqueued <= 0) {
      baselineStatus = 'limited';
    }
    const productStatus =
      baselineStatus === 'empty' ? 'insufficient_evidence' : 'watching';
    const historySeededAt = new Date();
    const update: Record<string, unknown> = {
      $set: {
        baselineStatus,
        baselineCatchupSourceIds: [],
        baselineCatchupUntil: null,
        createStep: 'done',
        productStatus,
        historySeededAt,
      },
    };
    // Baseline empty/limited: mark weak coverage honestly and set hint; on ready only clear topic_may_be_narrow
    if (baselineStatus === 'empty' || baselineStatus === 'limited') {
      (update.$set as Record<string, unknown>).sourceCoverageStatus = 'weak';
      update.$addToSet = { createHints: 'coverage_weak' satisfies MonitorCreateHint };
    } else {
      update.$pull = { createHints: 'topic_may_be_narrow' satisfies MonitorCreateHint };
    }
    await this.monitorModel.updateOne({ _id: monitorOid, deletedAt: null }, update).exec();
    this.logger.log(
      `event=monitor_baseline_done monitorId=${monitorId} baseline=${baselineStatus} developments=${developmentCount} rematchEnqueued=${rematch.rematchEnqueued}`,
    );
  }

  /** On create baseline failure end pending so conversation does not stall in organizing. */
  async markBaselineFailed(monitorId: string): Promise<void> {
    if (!Types.ObjectId.isValid(monitorId)) return;
    const res = await this.monitorModel
      .updateOne(
        {
          _id: new Types.ObjectId(monitorId),
          deletedAt: null,
          baselineStatus: 'pending',
        },
        {
          $set: {
            baselineStatus: 'failed',
            createStep: 'done',
            productStatus: 'watching',
            historySeededAt: new Date(),
          },
        },
      )
      .exec();
    if (res.modifiedCount) {
      this.logger.warn(`event=monitor_baseline_failed monitorId=${monitorId}`);
    }
  }

  /** Ops admin: cross-user monitor source bindings and min cosine */
  async patchSourcesForAdmin(
    monitorId: string,
    adminUserId: string,
    dto: PatchMonitorSourcesDto,
  ): Promise<MonitorPublic> {
    const monitor = await this.loadMonitorForAdmin(monitorId);
    return this.applyPatchSources(monitor, dto, adminUserId, 'admin');
  }

  async patchEmailPreference(
    monitorId: string,
    userId: string,
    emailOnDevelopmentUpdate: boolean,
  ): Promise<MonitorPublic> {
    const monitor = await this.loadOwnedMonitor(monitorId, userId);
    this.assertWritableOrForkRequired(monitor, userId);
    const next = Boolean(emailOnDevelopmentUpdate);
    if (next) {
      await this.assertCanEnableEmailAlerts(userId);
    }
    monitor.emailOnDevelopmentUpdate = next;
    await monitor.save();
    this.logger.log(
      `monitor_patch_email_preference monitorId=${monitorId} userId=${userId} on=${monitor.emailOnDevelopmentUpdate}`,
    );
    return this.serializeMonitor(monitor);
  }

  async patchNotifyPolicy(
    monitorId: string,
    userId: string,
    notifyPolicy: string,
  ): Promise<MonitorPublic> {
    const monitor = await this.loadOwnedMonitor(monitorId, userId);
    this.assertWritableOrForkRequired(monitor, userId);
    monitor.notifyPolicy = normalizeMonitorNotifyPolicy(notifyPolicy);
    await monitor.save();
    this.logger.log(
      `monitor_patch_notify_policy monitorId=${monitorId} userId=${userId} policy=${monitor.notifyPolicy}`,
    );
    return this.serializeMonitor(monitor);
  }

  async patchTopicScopeForAdmin(
    monitorId: string,
    adminUserId: string,
    dto: PatchMonitorTopicScopeDto,
  ): Promise<MonitorPublic> {
    const monitor = await this.loadMonitorForAdmin(monitorId);
    return this.applyPatchTopicScope(monitor, dto, adminUserId, 'admin');
  }

  private async applyPatchTopicScope(
    monitor: MonitorDocument,
    dto: PatchMonitorTopicScopeDto,
    actorUserId: string,
    actorRole: 'owner' | 'admin',
  ): Promise<MonitorPublic> {
    const monitorId = String(monitor._id);
    const prev = normalizeTopicScope(monitor.topicScope);
    const next = normalizeTopicScope({
      focus: dto.focus ?? prev.focus,
      exclude: dto.exclude ?? prev.exclude,
      notes: dto.notes !== undefined ? dto.notes : prev.notes,
    });
    if (topicScopeEquals(prev, next)) {
      return this.serializeMonitor(monitor);
    }
    monitor.topicScope = next;
    await monitor.save();
    await this.scheduler.enqueueReindexMonitor(monitorId, true, { trigger: 'api' });
    this.logger.log(
      `monitor_patch_topic_scope monitorId=${monitorId} actorUserId=${actorUserId} actorRole=${actorRole} focus=${next.focus.length} exclude=${next.exclude.length} notesLen=${next.notes.length}`,
    );
    return this.serializeMonitor(monitor);
  }

  private async loadMonitorForAdmin(monitorId: string): Promise<MonitorDocument> {
    if (!Types.ObjectId.isValid(monitorId)) {
      throw new NotFoundException('monitor_not_found');
    }
    const doc = await this.monitorModel
      .findOne({ _id: new Types.ObjectId(monitorId), ...notDeletedFilter() })
      .exec();
    if (!doc) {
      throw new NotFoundException('monitor_not_found');
    }
    return doc;
  }

  async setSourceCoverageStatus(monitorId: string, status: MonitorSourceCoverageStatus): Promise<void> {
    await this.syncSourceCoverageHints(monitorId, status);
  }

  private async applyPatchSources(
    monitor: MonitorDocument,
    dto: PatchMonitorSourcesDto,
    actorUserId: string,
    actorRole: 'owner' | 'admin',
    opts?: { reindexBackfill?: boolean },
  ): Promise<MonitorPublic> {
    const monitorId = String(monitor._id);
    const prevIds = (monitor.sourceIds ?? []).map((x) => String(x));
    const resolved = await this.resolveValidSourceObjectIds(dto.sourceIds ?? prevIds);
    const nextIds = resolved.map((x) => String(x));
    const prevBindings = normalizeMonitorSourceBindings(monitor.sourceBindings, prevIds);
    const rawBindings =
      dto.sourceBindings !== undefined
        ? dto.sourceBindings
        : nextIds.map((sourceId) => {
            const prev = prevBindings.find((binding) => binding.sourceId === sourceId);
            return {
              sourceId,
              role: prev?.role ?? MONITOR_SOURCE_ROLE.Reference,
              feedStrictness: prev?.feedStrictness,
            };
          });
    let nextBindings = this.normalizeBindingsForSourceIds(nextIds, rawBindings);
    if (dto.sourceBindings === undefined) {
      const prevIdSet = new Set(prevIds);
      const addedIds = nextIds.filter((sourceId) => !prevIdSet.has(sourceId));
      if (addedIds.length) {
        const addedIdSet = new Set(addedIds);
        const inferredAdded = applyPrimarySubjectFeedInference(
          nextBindings.filter((binding) => addedIdSet.has(binding.sourceId)),
          await this.loadSourcesForPrimaryInference(addedIds),
          {
            title: monitor.title,
            description: monitor.description,
            topicPrompt: monitor.topicPrompt,
            keywords: monitor.keywords ?? [],
            entities: monitor.entities ?? [],
          },
        );
        const inferredById = new Map(inferredAdded.map((binding) => [binding.sourceId, binding]));
        nextBindings = nextBindings.map((binding) => inferredById.get(binding.sourceId) ?? binding);
      }
    }
    const coverageMeta = await this.loadCoverageSourceMeta(nextIds);
    const metaById = new Map(coverageMeta.map((m) => [m.id, m]));
    const demoted = this.demoteWeakPrimaryBindings(nextBindings, metaById);
    nextBindings = demoted.bindings.map((binding) => ({
      sourceId: binding.sourceId,
      role: binding.role,
      feedStrictness: normalizeFeedStrictness(binding.feedStrictness, binding.role),
    }));
    monitor.sourceBindings = nextBindings.map((binding) => ({
      sourceId: new Types.ObjectId(binding.sourceId),
      role: binding.role,
      feedStrictness: binding.feedStrictness,
    })) as typeof monitor.sourceBindings;
    // sourceIds is a denormalized projection of sourceBindings
    monitor.sourceIds = sourceIdsFromBindings(nextBindings).map((id) => new Types.ObjectId(id));
    const prevMinCosine = monitor.minCosine;
    if (dto.minCosine !== undefined) {
      monitor.minCosine = dto.minCosine;
    }
    const coverageStatus = evaluateSourceCoverage({
      sourceCount: nextIds.length,
      bindings: nextBindings,
      sourcesMeta: coverageMeta,
    });
    monitor.sourceCoverageStatus = coverageStatus;
    await monitor.save();
    await this.syncSourceCoverageHints(monitorId, coverageStatus);
    const sourcesChanged = this.sourceIdsChanged(prevIds, nextIds);
    const minCosineChanged =
      dto.minCosine !== undefined && normalizeMinCosine(dto.minCosine) !== normalizeMinCosine(prevMinCosine);
    const bindingsUpdated = this.sourceBindingsChanged(prevBindings, nextBindings);
    const settingsChanged = sourcesChanged || bindingsUpdated || minCosineChanged;
    const shouldAdminResync = actorRole === 'admin' && settingsChanged;

    await this.syncMonitorVectorPayload(monitor);
    await this.monitoredSources.applyMonitorSourceDiff(prevIds, nextIds);
    if (sourcesChanged) {
      const reindexBackfill = opts?.reindexBackfill !== false;
      await this.scheduler.enqueueReindexMonitor(monitorId, reindexBackfill, { trigger: 'api' });
    }
    this.logger.log(
      `monitor_patch_sources monitorId=${monitorId} actorUserId=${actorUserId} actorRole=${actorRole} ownerUserId=${String(monitor.userId)} sourceCount=${resolved.length} coverage=${coverageStatus} demotedPrimary=${demoted.demotedIds.length} minCosineChanged=${minCosineChanged} sourcesChanged=${sourcesChanged} bindingsUpdated=${bindingsUpdated} adminResync=${shouldAdminResync} reindexBackfill=${opts?.reindexBackfill !== false}`,
    );
    return this.serializeMonitor(monitor);
  }

  private async resolveValidSourceObjectIds(ids: string[]): Promise<Types.ObjectId[]> {
    const unique = [...new Set(ids.map((x) => x.trim()).filter((x) => Types.ObjectId.isValid(x)))];
    if (unique.length === 0) return [];
    const oids = unique.map((id) => new Types.ObjectId(id));
    const found = await this.sourceModel
      .find({
        _id: { $in: oids },
        enabled: true,
        ...notDeletedFilter(),
      })
      .select({ _id: 1 })
      .lean()
      .exec();
    const foundSet = new Set(found.map((f) => String(f._id)));
    const ordered: Types.ObjectId[] = [];
    for (let i = 0; i < oids.length; i++) {
      const id = oids[i];
      if (foundSet.has(String(id))) ordered.push(id);
    }
    if (ordered.length !== unique.length) {
      throw new BadRequestException('monitor_invalid_or_disabled_source');
    }
    return ordered;
  }

  /**
   * Official monitor subscription catalog: subscribable (ready, not paused) officials + user subscribed flag.
   * Shared base (copy/metrics/latest developments) cached in-process 1h per locale; subscription computed per request.
   * userId empty skips subscription query. Base metrics use platform default timezone.
   */
  async listOfficialCatalog(
    userId?: string | null,
    viewerLocale?: SupportedLocale,
  ): Promise<
    Array<{
      id: string;
      title: string;
      description: string;
      topicPrompt: string;
      subscribed: boolean;
      subscribedAt: string | null;
      subscriptionMuted: boolean | null;
      sourceCount: number;
      createStatus: string;
      heatIndex: number | null;
      newLast24h: number;
      lastActivityAt: string | null;
      publicCategory: PublicMonitorCategory;
      coverImageUrl: string;
      recentDevelopments: OfficialCatalogRecentDevelopment[];
    }>
  > {
    const uid = String(userId ?? '').trim();
    const locale =
      viewerLocale ??
      (uid
        ? await this.userPreferences.getLocaleOrDefault(uid)
        : resolveAppDefaultLocale(this.platform().app.defaultLocale));

    const baseRows = await this.loadOfficialCatalogBaseCached(locale);
    if (!baseRows.length) return [];

    let subByMonitor = new Map<
      string,
      { createdAt: Date; muted: boolean }
    >();
    if (uid) {
      const subs = await this.subscriptions.listByUser(uid);
      subByMonitor = new Map(
        subs.map((s) => [s.monitorId, { createdAt: s.createdAt, muted: s.muted }]),
      );
    }

    return baseRows.map((row) => {
      const sub = subByMonitor.get(row.id);
      return {
        id: row.id,
        title: row.title,
        description: row.description,
        topicPrompt: row.topicPrompt,
        subscribed: Boolean(sub),
        subscribedAt: sub?.createdAt ? sub.createdAt.toISOString() : null,
        subscriptionMuted: sub ? Boolean(sub.muted) : null,
        sourceCount: row.sourceCount,
        createStatus: row.createStatus,
        heatIndex: row.heatIndex,
        newLast24h: row.newLast24h,
        lastActivityAt: row.lastActivityAt,
        publicCategory: row.publicCategory,
        coverImageUrl: row.coverImageUrl,
        recentDevelopments: row.recentDevelopments ?? [],
      };
    });
  }

  private async loadOfficialCatalogBaseCached(
    locale: SupportedLocale,
  ): Promise<OfficialCatalogCachedRow[]> {
    const cacheKey = locale;
    const hit = this.officialCatalogBaseCache.get(cacheKey);
    const nowMs = Date.now();
    if (hit && hit.expiresAt > nowMs) return hit.rows;

    const inflight = this.officialCatalogInflight.get(cacheKey);
    if (inflight) return inflight;

    const pending = this.buildOfficialCatalogBase(locale, nowMs)
      .then((rows) => {
        this.officialCatalogBaseCache.set(cacheKey, {
          expiresAt: Date.now() + OFFICIAL_CATALOG_CACHE_TTL_MS,
          rows,
        });
        return rows;
      })
      .finally(() => {
        this.officialCatalogInflight.delete(cacheKey);
      });
    this.officialCatalogInflight.set(cacheKey, pending);
    return pending;
  }

  private async buildOfficialCatalogBase(
    locale: SupportedLocale,
    nowMs: number,
  ): Promise<OfficialCatalogCachedRow[]> {
    // Base shared per locale; heat calendar buckets use platform TZ to avoid visitor-tz cache fragmentation
    const tzRaw = String(this.platform().app.defaultTimezone ?? '').trim();
    const metricsTz =
      tzRaw && isValidIanaTimeZone(tzRaw) ? tzRaw : FALLBACK_APP_TIME_ZONE;

    const docs = await this.monitorModel
      .find({
        isOfficial: true,
        deletedAt: null,
        pausedAt: null,
        createStatus: 'ready',
      })
      .sort({ displayOrder: 1, createdAt: -1 })
      .select({
        title: 1,
        titleI18n: 1,
        description: 1,
        descriptionI18n: 1,
        topicPrompt: 1,
        publicCategory: 1,
        coverImageUrl: 1,
        sourceIds: 1,
        createStatus: 1,
        userId: 1,
        displayOrder: 1,
        isOfficial: 1,
      })
      .lean()
      .exec();
    if (!docs.length) return [];

    const rh = this.defaultRecentHours();
    const periodStartMs = nowMs - rh * 3600000;

    const metricEntries = await Promise.all(
      docs.map(async (d) => {
        const id = String(d._id);
        try {
          const ownerUserId = String(d.userId);
          const sourceCount = Array.isArray(d.sourceIds) ? d.sourceIds.length : 0;
          const [alerts, developmentCount, developmentActivityMs] = await Promise.all([
            this.alertMetrics.listAlertsInWindow(id, periodStartMs, nowMs, ownerUserId),
            this.alertMetrics.countDevelopmentsInWindow(id, rh),
            this.alertMetrics.latestDevelopmentActivityMs(id, periodStartMs, nowMs),
          ]);
          const metrics = this.alertMetrics.computeMetricsFromAlerts(
            alerts,
            metricsTz,
            sourceCount,
            nowMs,
            developmentCount,
            developmentActivityMs,
          );
          return [
            id,
            {
              heatIndex: metrics.heatIndex,
              newLast24h: metrics.newLast24h,
              lastActivityAt: metrics.lastActivityAt,
            },
          ] as const;
        } catch {
          return [id, { heatIndex: null, newLast24h: 0, lastActivityAt: null }] as const;
        }
      }),
    );
    const metricsById = new Map(metricEntries);

    const recentEntries = await Promise.all(
      docs.map(async (d) => {
        const id = String(d._id);
        try {
          // Same as monitor timeline: timelineAt desc, latest 3
          const listed = await this.developments.listForMonitor(id, {
            page: 1,
            pageSize: 3,
          });
          const localized = await this.developmentLocalization.localizeDevelopments(
            listed.items,
            locale,
            {},
            { waitForLlm: false },
          );
          const recent: OfficialCatalogRecentDevelopment[] = localized.map((dev) => {
            const stamp = String(dev.occurredAt || dev.timelineAt || '').trim();
            const precision =
              String(dev.timePrecision ?? '').trim() === 'day' ? 'day' : 'instant';
            return {
              id: dev.id,
              title: String(dev.title ?? '').trim() || '进展',
              timelineAt: stamp || null,
              timePrecision: precision,
            };
          });
          return [id, recent] as const;
        } catch {
          return [id, [] as OfficialCatalogRecentDevelopment[]] as const;
        }
      }),
    );
    const recentById = new Map(recentEntries);

    return docs.map((d) => {
      const id = String(d._id);
      const metrics = metricsById.get(id) ?? {
        heatIndex: null,
        newLast24h: 0,
        lastActivityAt: null,
      };
      const title = resolveMonitorTitleI18n(
        (d as { titleI18n?: unknown }).titleI18n as never,
        locale,
        String(d.title ?? ''),
      );
      const description = resolveMonitorDescriptionI18n(
        (d as { descriptionI18n?: unknown }).descriptionI18n as never,
        locale,
        String(d.description ?? ''),
      ).slice(0, 400);
      return {
        id,
        title,
        description,
        topicPrompt: String(d.topicPrompt ?? '').slice(0, 500),
        sourceCount: Array.isArray(d.sourceIds) ? d.sourceIds.length : 0,
        createStatus: String(d.createStatus ?? 'ready'),
        heatIndex: metrics.heatIndex,
        newLast24h: metrics.newLast24h,
        lastActivityAt: metrics.lastActivityAt,
        publicCategory: normalizePublicMonitorCategory(d.publicCategory),
        coverImageUrl: String(d.coverImageUrl ?? ''),
        ownerUserId: String(d.userId ?? ''),
        recentDevelopments: recentById.get(id) ?? [],
      };
    });
  }

  async subscribe(monitorId: string, userId: string) {
    const sub = await this.subscriptions.subscribe(monitorId, userId);
    this.localizeJob.enqueueForSubscriber(monitorId, userId).catch((e) => {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.warn(`event=localize_enqueue_fail monitorId=${monitorId} userId=${userId} err=${msg}`);
    });
    return {
      monitorId: sub.monitorId,
      subscribedAt: sub.createdAt.toISOString(),
      muted: sub.muted,
      pushOnDevelopmentUpdate: sub.pushOnDevelopmentUpdate,
      emailOnDevelopmentUpdate: sub.emailOnDevelopmentUpdate,
    };
  }

  async unsubscribe(monitorId: string, userId: string): Promise<{ ok: true }> {
    await this.subscriptions.unsubscribe(monitorId, userId);
    return { ok: true };
  }

  async patchSubscription(
    monitorId: string,
    userId: string,
    patch: {
      muted?: boolean;
      pushOnDevelopmentUpdate?: boolean;
      emailOnDevelopmentUpdate?: boolean;
    },
  ) {
    if (patch.emailOnDevelopmentUpdate === true) {
      await this.assertCanEnableEmailAlerts(userId);
    }
    const sub = await this.subscriptions.patchPreferences(monitorId, userId, patch);
    return {
      monitorId: sub.monitorId,
      subscribedAt: sub.createdAt.toISOString(),
      muted: sub.muted,
      pushOnDevelopmentUpdate: sub.pushOnDevelopmentUpdate,
      emailOnDevelopmentUpdate: sub.emailOnDevelopmentUpdate,
    };
  }

  async softDelete(monitorId: string, userId: string): Promise<void> {
    const monitor = await this.loadOwnedMonitor(monitorId, userId);
    this.assertWritableOrForkRequired(monitor, userId);
    await this.softDeleteMonitorDoc(monitor, userId);
  }

  /** Ops admin: cross-user soft-delete monitor */
  async softDeleteForAdmin(monitorId: string): Promise<void> {
    if (!Types.ObjectId.isValid(monitorId)) {
      throw new NotFoundException('monitor_not_found');
    }
    const monitor = await this.monitorModel
      .findOne({ _id: new Types.ObjectId(monitorId), ...notDeletedFilter() })
      .exec();
    if (!monitor) {
      throw new NotFoundException('monitor_not_found');
    }
    await this.softDeleteMonitorDoc(monitor, String(monitor.userId));
  }

  private async softDeleteMonitorDoc(monitor: MonitorDocument, logUserId: string): Promise<void> {
    const monitorId = String(monitor._id);
    const prevIds = (monitor.sourceIds ?? []).map((x) => String(x));
    await this.scheduler.cancelPendingForMonitor(monitorId);
    await this.monitorModel
      .updateOne({ _id: monitor._id }, { $set: { deletedAt: new Date() } })
      .exec();
    if (Boolean(monitor.isOfficial)) {
      try {
        const removed = await this.subscriptions.deleteAllForMonitor(monitorId);
        this.logger.log(
          `monitor_soft_delete_subscriptions monitorId=${monitorId} removed=${removed}`,
        );
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        this.logger.warn(
          `event=soft_delete_subscriptions_fail monitorId=${monitorId} err=${msg}`,
        );
      }
    }
    await this.monitoredSources.applyMonitorSourceDiff(prevIds, []);
    await this.vectorStore.deleteMonitor(monitorId);
    await this.notifications.deleteByMonitorId(monitorId);
    this.logger.log(`monitor_soft_delete monitorId=${monitorId} userId=${logUserId}`);
  }

  /**
   * After source soft-delete: remove from all non-deleted monitors' sourceIds, fix monitoredByCount, sync Qdrant monitor payload.
   */
  async detachSourcesFromMonitors(sourceIds: string[]): Promise<{ monitorsAffected: number }> {
    const removeSet = new Set(
      sourceIds.map((id) => id.trim()).filter((id) => Types.ObjectId.isValid(id)),
    );
    if (removeSet.size === 0) return { monitorsAffected: 0 };

    const removeOids = [...removeSet].map((id) => new Types.ObjectId(id));
    const monitors = await this.monitorModel
      .find({
        sourceIds: { $in: removeOids },
        ...notDeletedFilter(),
      })
      .exec();
    if (!monitors.length) return { monitorsAffected: 0 };

    const CONC = 6;
    let monitorsAffected = 0;

    const processOne = async (monitor: MonitorDocument): Promise<boolean> => {
      const prevIds = (monitor.sourceIds ?? []).map((x) => String(x));
      const keptBindings = normalizeMonitorSourceBindings(monitor.sourceBindings, prevIds).filter(
        (binding) => !removeSet.has(binding.sourceId),
      );
      const nextIds = sourceIdsFromBindings(keptBindings);
      if (prevIds.length === nextIds.length && nextIds.every((id, i) => id === prevIds[i])) {
        // Also check bindings length in case sourceIds already matched but bindings stale
        const prevBindingCount = Array.isArray(monitor.sourceBindings)
          ? monitor.sourceBindings.length
          : 0;
        if (prevBindingCount === keptBindings.length) return false;
      }

      const monitorId = String(monitor._id);
      try {
        monitor.sourceBindings = keptBindings.map((binding) => ({
          sourceId: new Types.ObjectId(binding.sourceId),
          role: binding.role,
          feedStrictness: binding.feedStrictness,
        })) as typeof monitor.sourceBindings;
        monitor.sourceIds = nextIds.map((id) => new Types.ObjectId(id));
        const coverageMeta = await this.loadCoverageSourceMeta(nextIds);
        const coverageStatus = evaluateSourceCoverage({
          sourceCount: nextIds.length,
          bindings: keptBindings,
          sourcesMeta: coverageMeta,
        });
        monitor.sourceCoverageStatus = coverageStatus;
        await monitor.save();
        await this.syncSourceCoverageHints(monitorId, coverageStatus);
        await this.monitoredSources.applyMonitorSourceDiff(prevIds, nextIds);
        await this.syncMonitorVectorPayload(monitor);
        return true;
      } catch (err) {
        this.logger.warn({
          message: 'monitor_detach_source_failed',
          monitorId,
          sourceIds: [...removeSet],
          err: err instanceof Error ? err.message : String(err),
        });
        return false;
      }
    };

    for (let i = 0; i < monitors.length; i += CONC) {
      const slice = monitors.slice(i, i + CONC);
      const results = await Promise.all(slice.map(processOne));
      monitorsAffected += results.filter(Boolean).length;
    }

    if (monitorsAffected > 0) {
      this.logger.log(
        `monitor_detach_sources sourceCount=${removeSet.size} monitorsAffected=${monitorsAffected}`,
      );
    }
    return { monitorsAffected };
  }
}

function alertDisplayQuoteFromDoc(alert: Record<string, unknown> | undefined): string | null {
  if (!alert) return null;
  const translated = String(alert.translatedQuote ?? '').trim();
  const quote = String(alert.quote ?? '').trim();
  const text = translated || quote;
  return text || null;
}

function toListDevelopmentPreview(item: {
  id: string;
  title: string;
  summary: string;
  lastMeaningfulAt: string | null;
  timelineAt: string;
  occurredAt: string;
  createdAt: string | null;
  primarySourceDisplayName?: string;
  primarySourceAvatarUrl?: string | null;
  sourcePreviews?: Array<{ sourceId: string; displayName: string; avatarUrl: string | null }>;
}): MonitorListDevelopmentPreviewPublic {
  return {
    id: item.id,
    title: item.title,
    summary: item.summary,
    lastMeaningfulAt: item.lastMeaningfulAt,
    timelineAt: item.timelineAt,
    occurredAt: item.occurredAt,
    createdAt: item.createdAt,
    primarySourceDisplayName: item.primarySourceDisplayName,
    primarySourceAvatarUrl: item.primarySourceAvatarUrl ?? null,
    sourcePreviews: (item.sourcePreviews ?? []).slice(0, 3),
  };
}
