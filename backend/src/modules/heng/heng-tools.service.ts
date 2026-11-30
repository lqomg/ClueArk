import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { tool } from '@openai/agents';
import { z } from 'zod';
import { FeedItem, FeedItemDocument } from '../feed-items/schemas/feed-item.schema';
import { Monitor, MonitorDocument } from '../monitors/schemas/monitor.schema';
import { Source, SourceDocument } from '../sources/schemas/source.schema';
import { pickMonitorJudge } from '../monitors/monitor-judge.util';
import { MonitorsService } from '../monitors/monitors.service';
import { MonitorCoverService } from '../monitors/cover/monitor-cover.service';
import {
  MONITOR_TRACK_MODES,
  MONITOR_NOTIFY_POLICIES,
  normalizeMonitorTrackMode,
  type MonitorTrackMode,
} from '../monitors/monitor-track.types';
import {
  SourceSelectionService,
  type SourceSelectionIntent,
} from '../monitors/source-selection.service';
import { loadHengRuntimeConfig } from '../llm/llm-env.config';
import { SystemSettingsService } from '../system-settings/system-settings.service';
import { OBJECT_STORAGE, type ObjectStorage } from '../object-storage/object-storage.types';
import { LoggerService } from '../logger';
import { VectorStoreService } from '../vector-store/vector-store.service';
import { FeedSimEmbeddingService } from '../feed-items/feed-sim-embedding.service';
import {
  EMBEDDING_TEXT_TYPE,
  MONITOR_RETRIEVAL_INSTRUCT,
  SOURCE_SELECTION_INSTRUCT,
} from '../feed-items/feed-embedding.types';
import { normalizeHengQuestions } from './heng-questions.util';
import { SourcesService } from '../sources/sources.service';
import {
  CreationBaselineService,
  type CreationBaselineEvent,
} from '../intel-agent/alert/creation-baseline.service';
import { DevelopmentsService } from '../intel-agent/developments/developments.service';
import { DevelopmentsReadLocalizationService } from '../intel-agent/developments/developments-read-localization.service';
import { MonitorSubscriptionsService } from '../monitor-subscriptions/monitor-subscriptions.service';
import { HengSession, HengSessionDocument } from './schemas/heng-session.schema';
import {
  FALLBACK_APP_LOCALE,
  type SupportedLocale,
} from '../../common/utils/locale.utils';
import {
  hengActivitySummary,
  hengBaselineProgressLine,
  hengCreationBaselineSummary,
  hengLinkedMonitorSystemNote,
  hengSampleTitleJoin,
} from './heng-ui-copy';
import {
  formatHengMonitorDetailBlock,
  toHengMonitorDetail,
  toHengMonitorListItem,
  type HengMonitorDetail,
} from './heng-monitor-context.util';
import { runHengWebFetch, runHengWebSearch } from './heng-web-remote.util';

function notDeletedFilter(): Record<string, unknown> {
  return { $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }] };
}

export type HengToolContext = {
  userId: string;
  sessionId: string;
  monitorId: string | null;
  setMonitorId: (id: string) => void;
  /** UI locale: source weighting and copy language aligned */
  locale?: SupportedLocale;
};

function cleanList(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => String(item ?? '').trim())
    .filter(Boolean)
    .slice(0, max);
}

function uniqueMerged(...lists: string[][]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const list of lists) {
    for (const item of list) {
      const t = item.trim();
      if (!t) continue;
      const key = t.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(t);
      if (out.length >= 20) return out;
    }
  }
  return out;
}

function clipTitle(value: string): string {
  const text = value.replace(/\s+/g, ' ').trim();
  return text.length <= 36 ? text : `${text.slice(0, 36)}…`;
}

function sampleTitles(locale: SupportedLocale, titles: string[]): string {
  return hengSampleTitleJoin(
    locale,
    titles.map((title) => clipTitle(title)).filter(Boolean),
  );
}

function baselineProgressLine(
  locale: SupportedLocale,
  event: CreationBaselineEvent,
): string {
  switch (event.type) {
    case 'search':
      return hengBaselineProgressLine(locale, { type: 'search' });
    case 'admitted': {
      const sample = sampleTitles(locale, event.titles);
      return hengBaselineProgressLine(locale, {
        type: 'admitted',
        count: event.count,
        sample: sample || undefined,
      });
    }
    case 'group':
      return hengBaselineProgressLine(locale, { type: 'group' });
    case 'grouped': {
      const sample = sampleTitles(locale, event.titles);
      return hengBaselineProgressLine(locale, {
        type: 'grouped',
        count: event.titles.length,
        sample: sample || undefined,
      });
    }
    case 'empty':
      return hengBaselineProgressLine(locale, { type: 'empty' });
    case 'no_groups':
      return hengBaselineProgressLine(locale, {
        type: 'no_groups',
        count: event.count,
      });
    default:
      return '';
  }
}

function recommendGuidance(trackMode: MonitorTrackMode): string {
  if (trackMode === 'activity') {
    return 'activity：优先绑定主体本人/官方一手账号，并在 bind_sources 时把本人/官方一手账号放进 primarySourceIds（切勿把 Commentary/Repost/Archive/sitemap 放进 primarySourceIds）；有 recentTopicHits 的官方/媒体源可放入普通 sourceIds 作补充。有质量时争取 10～20 个，不够则宁少勿滥、禁止凑数。候选缺本人官号/官方一手时：必须先 web_search 再 suggest_source 外寻 X/官方 RSS/HTML 列表，禁止硬源不足时直接凑绑。';
  }
  if (trackMode === 'threshold') {
    return 'threshold：优先绑定能覆盖指标与关键实体的官方/权威源；若有唯一官方发布源可放入 primarySourceIds。有质量时争取 10～20 个，不够则宁少勿滥。候选不够或官方发布源缺失时：必须先 web_search 再 suggest_source（官方 RSS/HTML 列表，禁止 Google News）。';
  }
  return 'state_change：优先绑定 recentTopicHits/均分高的源；若有明确的主体官方一手源（官方博客/官号/监管机构/公告列表），可在 bind_sources 时放入 primarySourceIds，其余媒体、转载与 sitemap 留作普通 sourceIds。有质量时争取 10～20 个，不够则宁少勿滥、禁止无关源凑数。主体/场域缺硬源或命中弱时：必须先 web_search 再 suggest_source 官方 HTML/RSS，禁止聚合搜索 RSS。';
}

type ActiveMonitorResult =
  | { ok: true; id: string }
  | { ok: false; error: 'monitor_required' | 'monitor_deleted' | 'monitor_not_found' };

@Injectable()
export class HengToolsService {
  private readonly logger: ReturnType<LoggerService['createLogger']>;

  constructor(
    @InjectModel(Monitor.name) private readonly monitorModel: Model<MonitorDocument>,
    @InjectModel(Source.name) private readonly sourceModel: Model<SourceDocument>,
    @InjectModel(FeedItem.name) private readonly feedItemModel: Model<FeedItemDocument>,
    @InjectModel(HengSession.name) private readonly sessionModel: Model<HengSessionDocument>,
    private readonly monitors: MonitorsService,
    private readonly monitorCover: MonitorCoverService,
    private readonly sourceSelection: SourceSelectionService,
    private readonly systemSettings: SystemSettingsService,
    private readonly vectorStore: VectorStoreService,
    private readonly embeddings: FeedSimEmbeddingService,
    private readonly sources: SourcesService,
    private readonly creationBaseline: CreationBaselineService,
    private readonly developments: DevelopmentsService,
    private readonly developmentsLocalization: DevelopmentsReadLocalizationService,
    private readonly subscriptions: MonitorSubscriptionsService,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(HengToolsService.name);
  }

  /**
   * @param includeCreate Create/edit monitor tools (upsert/bind/…); disable for greetings without a linked monitor.
   * @param allowAskUser ask_user tool; enable with the create-monitor flow.
   */
  buildTools(
    ctx: HengToolContext,
    opts: { includeCreate?: boolean; allowAskUser?: boolean } = {},
  ) {
    const includeCreate = opts.includeCreate !== false;
    const allowAskUser = opts.allowAskUser !== false && includeCreate;
    return [
      this.listMyMonitorsTool(ctx),
      this.getMonitorDetailTool(ctx),
      this.getMonitorRecentDevelopmentsTool(ctx),
      ...(includeCreate
        ? [
            ...(allowAskUser ? [this.askUserTool()] : []),
            this.webSearchTool(),
            this.webFetchTool(),
            this.searchCorpusTool(),
            this.upsertMonitorTool(ctx),
            this.recommendSourcesTool(ctx),
            this.bindSourcesTool(ctx),
            this.organizeBaselineTool(ctx),
            this.suggestSourceTool(ctx),
          ]
        : []),
    ];
  }

  /** Linked monitor metadata this session (owned or subscribed official; injected in transcript). */
  async buildLinkedMonitorSystemNote(
    userId: string,
    monitorId: string | null | undefined,
    locale: SupportedLocale,
  ): Promise<string> {
    if (!monitorId || !Types.ObjectId.isValid(monitorId)) return '';
    const access = await this.loadAccessibleMonitorDetail(userId, monitorId);
    if (!access) return '';
    return hengLinkedMonitorSystemNote(
      locale,
      formatHengMonitorDetailBlock(access.detail),
      access.writable ? 'owned' : 'subscribed_official',
    );
  }

  /**
   * Heng read access: owned monitors or subscribed official monitors.
   * writable=true for owners (upsert/bind); official subscriptions are read-only for developments.
   */
  private async loadAccessibleMonitorDetail(
    userId: string,
    monitorId: string,
  ): Promise<{ detail: HengMonitorDetail; writable: boolean } | null> {
    if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(monitorId)) {
      return null;
    }
    const mon = await this.monitorModel
      .findOne({
        _id: new Types.ObjectId(monitorId),
        ...notDeletedFilter(),
      })
      .select({
        userId: 1,
        isOfficial: 1,
        title: 1,
        description: 1,
        trackMode: 1,
        notifyPolicy: 1,
        productStatus: 1,
        baselineStatus: 1,
        sourceCoverageStatus: 1,
        sourceIds: 1,
        sourceBindings: 1,
        entities: 1,
        topicScope: 1,
        judge: 1,
        updatedAt: 1,
      })
      .lean()
      .exec();
    if (!mon) return null;
    const owned = String(mon.userId) === userId;
    if (!owned) {
      if (!Boolean(mon.isOfficial)) return null;
      const subscribed = await this.subscriptions.isSubscribed(monitorId, userId);
      if (!subscribed) return null;
    }
    const nameById = await this.loadSourceDisplayNames(
      (mon.sourceBindings ?? []).map((b) => b.sourceId).concat(mon.sourceIds ?? []),
    );
    return {
      detail: toHengMonitorDetail(mon, nameById),
      writable: owned,
    };
  }

  private async loadOwnedMonitorDetail(
    userId: string,
    monitorId: string,
  ): Promise<HengMonitorDetail | null> {
    const access = await this.loadAccessibleMonitorDetail(userId, monitorId);
    if (!access?.writable) return null;
    return access.detail;
  }

  private async loadSourceDisplayNames(
    rawIds: unknown[],
  ): Promise<Map<string, string>> {
    const ids = rawIds
      .map((id) => String(id ?? ''))
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));
    const unique = [...new Map(ids.map((id) => [String(id), id])).values()];
    if (!unique.length) return new Map();
    const rows = await this.sourceModel
      .find({ _id: { $in: unique } })
      .select({ displayName: 1 })
      .lean()
      .exec();
    const map = new Map<string, string>();
    for (const row of rows) {
      map.set(String(row._id), String(row.displayName ?? '').trim());
    }
    return map;
  }

  private listMyMonitorsTool(ctx: HengToolContext) {
    return tool({
      name: 'list_my_monitors',
      description:
        '列出当前用户自建（属主）专题的轻量目录：标题、追踪模式、提醒策略、状态、信源数。用于回答「我有哪些专题」、改写前去重、把用户口中的旧专题对上 monitorId。不含官方订阅目录。不返回进展正文。',
      parameters: z.object({
        limit: z.number().int().min(1).max(50).optional(),
        query: z
          .string()
          .max(80)
          .optional()
          .describe('可选：按标题关键词过滤（子串，不区分大小写）'),
      }),
      execute: async ({ limit, query }) => {
        const take = limit ?? 30;
        const uid = new Types.ObjectId(ctx.userId);
        const filter: Record<string, unknown> = {
          userId: uid,
          isOfficial: { $ne: true },
          ...notDeletedFilter(),
        };
        const q = String(query ?? '').trim().slice(0, 80);
        if (q) {
          const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          filter.title = { $regex: escaped, $options: 'i' };
        }
        const docs = await this.monitorModel
          .find(filter)
          .select({
            title: 1,
            trackMode: 1,
            notifyPolicy: 1,
            productStatus: 1,
            baselineStatus: 1,
            sourceCoverageStatus: 1,
            sourceIds: 1,
            updatedAt: 1,
          })
          .sort({ updatedAt: -1 })
          .limit(take)
          .lean()
          .exec();
        const monitors = docs.map((doc) => toHengMonitorListItem(doc));
        return {
          ok: true,
          count: monitors.length,
          monitors,
          hint:
            monitors.length === 0
              ? 'user_has_no_owned_monitors'
              : 'prefer_reuse_similar_monitor_over_creating_duplicate',
        };
      },
    });
  }

  private getMonitorDetailTool(ctx: HengToolContext) {
    return tool({
      name: 'get_monitor_detail',
      description:
        '读取用户可访问专题的元信息（自建属主，或已关注的官方专题）：描述、门禁准则、实体、已绑主源/参考源、状态。attach=true 将会话对齐到该专题；仅属主专题可随后 upsert/bind，官方订阅专题只读问进展。进展时间线请用 get_monitor_recent_developments。',
      parameters: z.object({
        monitorId: z.string().min(1).max(64),
        attach: z
          .boolean()
          .optional()
          .describe('true=将会话对齐到该专题；属主可改写，官方订阅仅便于继续问进展'),
      }),
      execute: async ({ monitorId, attach }) => {
        const id = String(monitorId ?? '').trim();
        if (!Types.ObjectId.isValid(id)) {
          return { ok: false, error: 'monitor_not_found' };
        }
        const access = await this.loadAccessibleMonitorDetail(ctx.userId, id);
        if (!access) return { ok: false, error: 'monitor_not_found' };
        const shouldAttach = attach === true;
        if (shouldAttach) {
          ctx.setMonitorId(access.detail.monitorId);
        }
        return {
          ok: true,
          ...access.detail,
          writable: access.writable,
          attached: shouldAttach,
        };
      },
    });
  }

  private getMonitorRecentDevelopmentsTool(ctx: HengToolContext) {
    return tool({
      name: 'get_monitor_recent_developments',
      description:
        '读取用户可访问专题的近期进展时间线（自建属主或已关注官方；短列表：标题、摘要、严重度、主时间戳）。用于回答「某某最近怎样了 / 有没有新进展」。须传 monitorId，或本会话已关联专题时可省略。只根据返回条目简述，禁止编造未返回的进展；完整巡视引导用户打开专题页。不改写专题。',
      parameters: z.object({
        monitorId: z
          .string()
          .min(1)
          .max(64)
          .optional()
          .describe('专题 id；缺省用本会话已关联的 monitorId'),
        limit: z
          .number()
          .int()
          .min(1)
          .max(10)
          .optional()
          .describe('条数，默认 5，最多 10'),
        recentHours: z
          .number()
          .int()
          .min(1)
          .max(24 * 90)
          .optional()
          .describe('仅看近 N 小时内的进展（绝对小时，非用户当地日数）；缺省不限窗'),
      }),
      execute: async ({ monitorId, limit, recentHours }) => {
        const rawId = String(monitorId ?? ctx.monitorId ?? '').trim();
        if (!rawId || !Types.ObjectId.isValid(rawId)) {
          return { ok: false, error: 'monitor_required' };
        }
        const access = await this.loadAccessibleMonitorDetail(ctx.userId, rawId);
        if (!access) return { ok: false, error: 'monitor_not_found' };
        const mon = access.detail;

        const take = limit ?? 5;
        const rows = await this.developments.listRecentForPrompt(mon.monitorId, {
          limit: take,
          recentHours,
        });
        const locale = ctx.locale ?? FALLBACK_APP_LOCALE;
        const localized = await this.developmentsLocalization.localizeDevelopments(
          rows,
          locale,
          { userId: ctx.userId, monitorId: mon.monitorId, invocationContext: 'api' },
          { waitForLlm: false },
        );
        const developments = localized.map((row) => ({
          developmentId: row.id,
          title: row.title,
          summary: row.summary,
          severity: row.severity,
          type: row.type,
          timelineAt: row.timelineAt,
          timePrecision: row.timePrecision,
          lastMeaningfulAt: row.lastMeaningfulAt,
          whyItMatters: row.whyItMatters,
          topicPath: `/app/topics/${mon.monitorId}/developments/${row.id}`,
        }));
        return {
          ok: true,
          monitorId: mon.monitorId,
          title: mon.title,
          writable: access.writable,
          count: developments.length,
          developments,
          hint:
            developments.length === 0
              ? 'no_recent_developments_point_user_to_topic_page_if_needed'
              : 'summarize_only_returned_items_then_offer_topic_page_for_full_timeline',
        };
      },
    });
  }

  private hengCfg() {
    return loadHengRuntimeConfig();
  }

  /** Writable tools require a bound monitor that exists and is not soft-deleted. */
  private async requireActiveMonitor(ctx: HengToolContext): Promise<ActiveMonitorResult> {
    if (!ctx.monitorId || !Types.ObjectId.isValid(ctx.monitorId)) {
      return { ok: false, error: 'monitor_required' };
    }
    const mon = await this.monitorModel
      .findOne({
        _id: new Types.ObjectId(ctx.monitorId),
        userId: new Types.ObjectId(ctx.userId),
      })
      .select({ deletedAt: 1 })
      .lean()
      .exec();
    if (!mon) return { ok: false, error: 'monitor_not_found' };
    if (mon.deletedAt != null) return { ok: false, error: 'monitor_deleted' };
    return { ok: true, id: ctx.monitorId };
  }

  private askUserTool() {
    // Zod intentionally loose (no maxLength/strict enum): strict schema triggers InvalidToolInput,
    // Real constraints in normalizeHengQuestions (clip/fix) to avoid false ask_user unavailable.
    return tool({
      name: 'ask_user',
      description:
        '建专题前向用户澄清关键细节与边界（1～3 题，每题 2～6 个选项）。只要关注范围、对象、一手/二手或排除项尚有未说明之处，优先先问清再建，不要擅自替用户默认拍板。寒暄或还没说想盯什么时禁止调用。不要重复用户已说清的内容；单选（single）或多选（multi）由你按问题性质自行决定；选项围绕这件事的具体切面与对象，禁止政治/经济/科技等空泛分类。',
      parameters: z.object({
        questions: z
          .array(
            z.object({
              id: z.string().optional(),
              prompt: z.string(),
              hint: z.string().nullable().optional(),
              selection: z.string(),
              options: z
                .array(
                  z.object({
                    id: z.string().optional(),
                    label: z.string(),
                    detail: z.string().nullable().optional(),
                  }),
                )
                .min(1)
                .max(8),
            }),
          )
          .min(1)
          .max(4),
      }),
      execute: async ({ questions }) => {
        const normalized = normalizeHengQuestions(questions);
        if (!normalized.length) {
          this.logger.warn(
            `ask_user_invalid_questions raw=${JSON.stringify(questions).slice(0, 500)}`,
          );
          return {
            ok: false,
            error: 'invalid_questions',
            hint: '每题需要 selection=single|multi、非空 prompt、至少 2 个带 label 的 options（1～3 题，单选/多选自由组合）。请修正后重试 ask_user，不要声称工具不可用。',
          };
        }
        return { ok: true, status: 'awaiting_user', questions: normalized };
      },
    });
  }

  private webSearchTool() {
    return tool({
      name: 'web_search',
      description:
        '联网搜索公开网页，返回标题、链接与摘要。一手硬源不足、池内候选命中弱或与主题无关时必须先调用本工具找出官方/栏目 URL 或 X 账号，再交 suggest_source 验收；不要用搜索结果直接当基线辅料。',
      parameters: z.object({
        query: z.string().min(1).max(300),
      }),
      execute: async ({ query }) => {
        const result = await runHengWebSearch(this.hengCfg().webSearch, query);
        if (result.ok === false) {
          this.logger.warn(`web_search_failed err=${result.error.slice(0, 200)}`);
        }
        return result;
      },
    });
  }

  private webFetchTool() {
    return tool({
      name: 'web_fetch',
      description:
        '抓取单个网页正文（Markdown/纯文本），用于核实公开信息或确认 web_search 找到的栏目/公告列表地址。不能代替 suggest_source 验收入池。优先使用运营配置的 Fetch 厂商；未配置时回退进程内直连。',
      parameters: z.object({
        url: z.string().url().max(2048),
      }),
      execute: async ({ url }) => {
        const cfg = this.hengCfg().webFetch ?? {
          enabled: false,
          endpoint: '',
          apiKey: '',
        };
        const result = await runHengWebFetch(cfg, url);
        if (result.ok === false) {
          this.logger.warn(`web_fetch_failed err=${result.error.slice(0, 200)}`);
          return { ok: false, error: result.error, text: '', title: '' };
        }
        return { ok: true, title: result.title, text: result.text };
      },
    });
  }

  private searchCorpusTool() {
    return tool({
      name: 'search_corpus',
      description:
        '在观枢已有条目中检索相关材料，仅用于核实内容。选源请用 recommend_sources，不要用本工具的 sourceId 直接绑源。',
      parameters: z.object({
        query: z.string().min(1).max(500),
        limit: z.number().int().min(1).max(20).optional(),
      }),
      execute: async ({ query, limit }) => {
        const take = limit ?? 8;
        try {
          if (this.embeddings.isEnabled() && this.vectorStore.isEnabled()) {
            const [vec] = await this.embeddings.embedBatch([query], {
              textType: EMBEDDING_TEXT_TYPE.Query,
            });
            if (vec?.length) {
              const now = Date.now();
              const hits = await this.vectorStore.searchFeedItemsByMonitorVectorGlobal(
                vec,
                now - 90 * 24 * 3600_000,
                now + 3600_000,
                take,
                0.2,
              );
              const ids = hits
                .map((h) => h.feedItemId)
                .filter((id) => Types.ObjectId.isValid(id))
                .map((id) => new Types.ObjectId(id));
              if (ids.length) {
                const items = await this.feedItemModel
                  .find({ _id: { $in: ids } })
                  .select({ title: 1, summary: 1, link: 1, sourceId: 1, publishedAt: 1 })
                  .lean()
                  .exec();
                return {
                  ok: true,
                  items: items.map((it) => ({
                    feedItemId: String(it._id),
                    sourceId: it.sourceId ? String(it.sourceId) : '',
                    title: String(it.title ?? '').slice(0, 200),
                    summary: String(it.summary ?? '').slice(0, 400),
                    link: String(it.link ?? ''),
                    publishedAt: it.publishedAt ?? null,
                  })),
                };
              }
            }
          }
        } catch (error) {
          const msg = error instanceof Error ? error.message : String(error);
          this.logger.warn(`search_corpus_vector_failed err=${msg.slice(0, 160)}`);
        }
        const regex = query.slice(0, 80).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const items = await this.feedItemModel
          .find({ title: { $regex: regex, $options: 'i' } })
          .sort({ publishedAt: -1 })
          .limit(take)
          .select({ title: 1, summary: 1, link: 1, sourceId: 1, publishedAt: 1 })
          .lean()
          .exec();
        return {
          ok: true,
          items: items.map((it) => ({
            feedItemId: String(it._id),
            sourceId: it.sourceId ? String(it.sourceId) : '',
            title: String(it.title ?? '').slice(0, 200),
            summary: String(it.summary ?? '').slice(0, 400),
            link: String(it.link ?? ''),
            publishedAt: it.publishedAt ?? null,
          })),
        };
      },
    });
  }

  private upsertMonitorTool(ctx: HengToolContext) {
    return tool({
      name: 'upsert_monitor',
      description:
        '创建或更新用户的监控专题。title 必须是「主体 + 关注切面/动作」（通常 8～20 字），严禁照搬用户随手输入的单个人名/公司名/行业大词；description 是专题页给用户看的 2～3 句说明；criteriaPrompt 是给门禁模型看的研判边界，必须包含「记：…；丢：…」，与 description 不要互相抄；entities 必须同时包含主体中英文名与核心代号/账号名（把被追踪主体排在最前，不要把平台名如 Truth Social/X 当实体）。更新已有专题时可传 monitorId（或先 get_monitor_detail attach:true）。若关联专题已删除，勿自动调用；仅当用户明确要求再建时传 recreate:true。新建前若意图可能与已有专题重叠，先 list_my_monitors 去重。',
      parameters: z.object({
        title: z
          .string()
          .min(1)
          .max(200)
          .describe('专题标题：主体 + 关注切面/动作（8～20 字），禁止只写裸人名、公司名或行业词'),
        description: z
          .string()
          .min(1)
          .max(400)
          .describe('给用户看的 2～3 句专题说明：具体盯谁的什么变化与侧面，勿复读 title 或抄 criteriaPrompt'),
        criteriaPrompt: z
          .string()
          .min(1)
          .max(2000)
          .describe('门禁研判准则：必须写明「记：哪些新增事实/表态/发布算进展；丢：哪些二手转述/旧闻/日常流水要丢弃」'),
        entities: z
          .array(z.string())
          .min(1)
          .max(15)
          .describe('关键实体列表：主体排最前，涉外/科技/机构专题须同时提供中文名与英文原名/缩写/官方 handle，勿把社交平台名当实体'),
        focus: z.array(z.string()).max(8).optional(),
        exclude: z.array(z.string()).max(8).optional(),
        trackMode: z.enum(MONITOR_TRACK_MODES).optional(),
        notifyPolicy: z.enum(MONITOR_NOTIFY_POLICIES).optional(),
        /** Explicit owned monitor to update; session aligns to it when provided */
        monitorId: z.string().min(1).max(64).optional(),
        /** true when linked monitor was deleted and user asked to recreate: create monitor and rebind session */
        recreate: z.boolean().optional(),
      }),
      execute: async (input) => {
        const title = input.title.trim().slice(0, 200);
        const description = input.description.trim().slice(0, 400);
        const criteriaPrompt = input.criteriaPrompt.trim().slice(0, 2000);
        const entities = cleanList(input.entities, 15);
        const focus = cleanList(input.focus, 8);
        const exclude = cleanList(input.exclude, 8);
        if (!title || !description || !criteriaPrompt || !entities.length) {
          return { ok: false, error: 'monitor_fields_required' };
        }
        const topicPrompt = `${title}\n${description}`.trim().slice(0, 600);
        const trackMode = input.trackMode ?? 'state_change';
        const notifyPolicy =
          input.notifyPolicy ?? (trackMode === 'activity' ? 'all' : 'important');
        const judge = pickMonitorJudge();
        judge.criteriaPrompt = criteriaPrompt;
        const uid = new Types.ObjectId(ctx.userId);
        const statusFields = {
          productStatus: 'researching' as const,
          createStatus: 'ready' as const,
          createStep: 'sources' as const,
          baselineStatus: 'pending' as const,
          trackMode,
          notifyPolicy,
        };
        const explicitId = String(input.monitorId ?? '').trim();
        if (explicitId) {
          if (!Types.ObjectId.isValid(explicitId)) {
            return { ok: false, error: 'monitor_not_found' };
          }
          const owned = await this.monitorModel
            .findOne({ _id: new Types.ObjectId(explicitId), userId: uid })
            .select({ deletedAt: 1 })
            .lean()
            .exec();
          if (!owned) return { ok: false, error: 'monitor_not_found' };
          if (owned.deletedAt != null && !input.recreate) {
            return { ok: false, error: 'monitor_deleted' };
          }
          if (owned.deletedAt == null) {
            ctx.setMonitorId(explicitId);
          }
        }
        let createNew = !(ctx.monitorId && Types.ObjectId.isValid(ctx.monitorId));
        if (!createNew && ctx.monitorId) {
          const existing = await this.monitorModel
            .findOne({ _id: new Types.ObjectId(ctx.monitorId), userId: uid })
            .select({ deletedAt: 1 })
            .lean()
            .exec();
          if (!existing) return { ok: false, error: 'monitor_not_found' };
          if (existing.deletedAt != null) {
            if (!input.recreate) return { ok: false, error: 'monitor_deleted' };
            createNew = true;
          } else {
            const doc = await this.monitorModel
              .findOneAndUpdate(
                { _id: new Types.ObjectId(ctx.monitorId), userId: uid, ...notDeletedFilter() },
                {
                  $set: {
                    title,
                    description,
                    topicPrompt,
                    topicScope: { focus, exclude, notes: '' },
                    entities,
                    judge,
                    criteriaPromptDefault: criteriaPrompt,
                    ...statusFields,
                  },
                },
                { new: true },
              )
              .lean()
              .exec();
            if (!doc) return { ok: false, error: 'monitor_not_found' };
            const monitorId = String(doc._id);
            const coverImageUrl = await this.monitorCover.generateAndPersist(
              monitorId,
              title,
              entities,
            );
            return {
              ok: true,
              monitorId,
              title: doc.title,
              trackMode,
              notifyPolicy,
              coverImageUrl: coverImageUrl ?? '',
            };
          }
        }
        if (!createNew) return { ok: false, error: 'monitor_not_found' };
        try {
          const created = await this.monitors.createOwned(ctx.userId, {
            title,
            description,
            topicPrompt,
            topicScope: { focus, exclude, notes: '' },
            keywords: [],
            entities,
            sourceIds: [],
            sourceBindings: [],
            sourceCoverageStatus: 'no_sources',
            minCosine: this.systemSettings.getCached().monitor.defaultMinCosine,
            judge,
            criteriaPromptDefault: criteriaPrompt,
            createError: '',
            semanticFacets: [],
            coverImageUrl: '',
            ...statusFields,
          });
          const monitorId = String(created._id);
          ctx.setMonitorId(monitorId);
          const coverImageUrl = await this.monitorCover.generateAndPersist(
            monitorId,
            title,
            entities,
          );
          return {
            ok: true,
            monitorId,
            title,
            trackMode,
            notifyPolicy,
            recreated: Boolean(input.recreate),
            coverImageUrl: coverImageUrl ?? '',
          };
        } catch (err: unknown) {
          const msg =
            err instanceof BadRequestException
              ? String(
                  typeof err.getResponse() === 'string'
                    ? err.getResponse()
                    : (err.getResponse() as { message?: string }).message ||
                        err.message,
                )
              : '';
          throw err;
        }
      },
    });
  }

  private recommendSourcesTool(ctx: HengToolContext) {
    return tool({
      name: 'recommend_sources',
      description:
        '根据当前专题意图，用信源画像语义 + 近约 90 天条目相关度召回已启用信源候选（含命中数/均分/样例标题）。绑源前必须先调用。看完候选后：若一手硬源不足或命中弱，必须 web_search + suggest_source；有质量时争取绑 10～20 个，不够则宁少勿滥，禁止无关源凑数。bind_sources 可传本工具与已验收 suggest 返回的 sourceId。',
      parameters: z.object({
        limit: z.number().int().min(3).max(30).optional(),
      }),
      execute: async ({ limit }) => {
        const active = await this.requireActiveMonitor(ctx);
        if (active.ok === false) return { ok: false, error: active.error, candidates: [] };
        if (!this.embeddings.isEnabled() || !this.vectorStore.isEnabled()) {
          return { ok: false, error: 'source_recommend_unavailable', candidates: [] };
        }

        const mon = await this.monitorModel
          .findOne({
            _id: new Types.ObjectId(active.id),
            userId: new Types.ObjectId(ctx.userId),
            ...notDeletedFilter(),
          })
          .select({
            title: 1,
            description: 1,
            criteriaPromptDefault: 1,
            entities: 1,
            keywords: 1,
            topicScope: 1,
            trackMode: 1,
          })
          .lean()
          .exec();
        if (!mon) return { ok: false, error: 'monitor_not_found', candidates: [] };

        const title = String(mon.title ?? '').trim();
        const description = String(mon.description ?? '').trim();
        const criteria = String(
          (mon as { criteriaPromptDefault?: string }).criteriaPromptDefault ?? '',
        ).trim();
        const criteriaForIntent = criteria && criteria !== description ? criteria : '';
        const entities = cleanList(mon.entities, 15);
        const keywords = cleanList(mon.keywords, 20);
        const scope = (mon as { topicScope?: { focus?: string[]; exclude?: string[] } })
          .topicScope;
        const focus = cleanList(scope?.focus, 8);
        const trackMode = normalizeMonitorTrackMode(mon.trackMode);
        const take = limit ?? (trackMode === 'activity' ? 16 : 20);

        const intentText = [title, description, criteriaForIntent, entities.join(' '), focus.join(' ')]
          .filter(Boolean)
          .join('\n')
          .slice(0, 1200);
        if (!intentText.trim()) {
          return { ok: false, error: 'monitor_fields_required', candidates: [] };
        }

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
          if (!queryVector?.length || !monitorVector?.length) {
            return { ok: false, error: 'source_recommend_embed_failed', candidates: [] };
          }

          const intent: SourceSelectionIntent = {
            description: (description || criteria || title).slice(0, 500),
            keywords: uniqueMerged(keywords, focus),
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
            userLocale: ctx.locale,
          };

          const raw = await this.sourceSelection.selectCandidates({
            intent,
            queryVector,
            monitorVector,
            limit: take,
          });
          const ranked = this.sourceSelection.rankForTrackMode(raw, trackMode, entities);
          const guidance = recommendGuidance(trackMode);

          return {
            ok: true,
            trackMode,
            guidance,
            candidates: ranked.map((c) => ({
              sourceId: c.id,
              displayName: c.displayName,
              kind: c.kind,
              score: c.score,
              sourceRole: c.profile.sourceRole,
              summary: c.profile.summary,
              recentTopicHits: c.recentTopicHits ?? 0,
              recentTopicAvgScore: c.recentTopicAvgScore ?? null,
              recentTopicEntityHits: c.recentTopicEntityHits ?? 0,
              sampleMatchedTitles: c.sampleMatchedTitles ?? [],
              entityMatchedTitles: c.entityMatchedTitles ?? [],
            })),
          };
        } catch (error) {
          const msg = error instanceof Error ? error.message : String(error);
          this.logger.warn(`recommend_sources_failed err=${msg.slice(0, 200)}`);
          return { ok: false, error: msg.slice(0, 200), candidates: [] };
        }
      },
    });
  }

  /**
   * If organize_baseline was skipped after bind-source, run once before end of turn.
   * Skip when no longer pending to avoid duplicate model calls.
   */
  async ensureCreationBaseline(
    userId: string,
    monitorId: string,
    sessionId?: string | null,
    locale: SupportedLocale = FALLBACK_APP_LOCALE,
  ): Promise<{ ok: boolean; summary: string; baselineStatus: string } | null> {
    if (!Types.ObjectId.isValid(monitorId) || !Types.ObjectId.isValid(userId)) return null;
    const mon = await this.monitorModel
      .findOne({
        _id: new Types.ObjectId(monitorId),
        userId: new Types.ObjectId(userId),
        ...notDeletedFilter(),
      })
      .select({ baselineStatus: 1, sourceIds: 1 })
      .lean()
      .exec();
    if (!mon) return null;
    if (String(mon.baselineStatus ?? '') !== 'pending') return null;
    if (!(mon.sourceIds?.length ?? 0)) return null;
    return this.runCreationBaseline(monitorId, sessionId, locale);
  }

  private async publishBaselineLine(sessionId: string | null | undefined, lines: string[]): Promise<void> {
    if (!sessionId || !Types.ObjectId.isValid(sessionId)) return;
    try {
      await this.sessionModel
        .updateOne(
          { _id: new Types.ObjectId(sessionId) },
          { $set: { baselineProgress: lines.slice(-8) } },
        )
        .exec();
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`baseline_progress_write_failed err=${msg.slice(0, 160)}`);
    }
  }

  private async runCreationBaseline(
    monitorId: string,
    sessionId?: string | null,
    locale: SupportedLocale = FALLBACK_APP_LOCALE,
  ): Promise<{
    ok: boolean;
    summary: string;
    baselineStatus: string;
    sourceCoverageStatus?: string;
    admitted: number;
    developments: number;
    error?: string;
  }> {
    const lines: string[] = [];
    const push = async (event: CreationBaselineEvent) => {
      const line = baselineProgressLine(locale, event);
      if (!line || lines[lines.length - 1] === line) return;
      lines.push(line);
      await this.publishBaselineLine(sessionId, lines);
    };
    try {
      const result = await this.creationBaseline.build(monitorId, push, { locale });
      await this.monitors.markBaselineAfterRematch(monitorId, {
        rematchCandidates: result.admitted,
        rematchEnqueued: result.developments,
      });
      const mon = await this.monitorModel
        .findById(monitorId)
        .select({ baselineStatus: 1, sourceCoverageStatus: 1 })
        .lean()
        .exec();
      const baselineStatus = String(mon?.baselineStatus ?? 'ready');
      const sourceCoverageStatus = String(mon?.sourceCoverageStatus ?? 'ready');
      if (baselineStatus === 'catching_up') {
        const catchupLine = hengCreationBaselineSummary(
          locale,
          baselineStatus,
          result.developments,
        );
        if (catchupLine && lines[lines.length - 1] !== catchupLine) {
          lines.push(catchupLine);
        }
      }
      return {
        ok: true,
        baselineStatus,
        sourceCoverageStatus,
        admitted: result.admitted,
        developments: result.developments,
        summary:
          lines.join('\n') ||
          hengCreationBaselineSummary(locale, baselineStatus, result.developments),
      };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`organize_baseline_failed monitorId=${monitorId} err=${msg.slice(0, 200)}`);
      lines.push(hengCreationBaselineSummary(locale, 'failed', 0));
      await this.publishBaselineLine(sessionId, lines);
      await this.monitors.markBaselineFailed(monitorId).catch(() => undefined);
      return {
        ok: false,
        error: msg.slice(0, 200),
        baselineStatus: 'failed',
        admitted: 0,
        developments: 0,
        summary: lines.join('\n'),
      };
    }
  }

  private organizeBaselineTool(ctx: HengToolContext) {
    return tool({
      name: 'organize_baseline',
      description:
        '绑源之后必须调用。用近约 90 天绑定源的库内条目写成进展；不要先 web_search，也不要传搜索辅料。不要等后台补嵌入。完成前不要收尾。',
      parameters: z.object({
        note: z.string().max(40).optional(),
      }),
      execute: async () => {
        const active = await this.requireActiveMonitor(ctx);
        if (active.ok === false) return { ok: false, error: active.error, summary: '' };
        const mon = await this.monitorModel
          .findOne({
            _id: new Types.ObjectId(active.id),
            userId: new Types.ObjectId(ctx.userId),
            ...notDeletedFilter(),
          })
          .select({ baselineStatus: 1, sourceIds: 1, sourceCoverageStatus: 1 })
          .lean()
          .exec();
        if (!mon) return { ok: false, error: 'monitor_not_found', summary: '' };
        const locale = ctx.locale ?? FALLBACK_APP_LOCALE;
        if (!(mon.sourceIds?.length ?? 0)) {
          return {
            ok: false,
            error: 'no_valid_source_ids',
            summary: hengActivitySummary(locale, 'no_bound_sources'),
          };
        }
        if (String(mon.baselineStatus ?? '') !== 'pending') {
          const baselineStatus = String(mon.baselineStatus ?? 'ready');
          return {
            ok: true,
            baselineStatus,
            sourceCoverageStatus: String(mon.sourceCoverageStatus ?? 'ready'),
            admitted: 0,
            developments: 0,
            summary: hengCreationBaselineSummary(locale, baselineStatus, 0),
            alreadyDone: true,
          };
        }
        return this.runCreationBaseline(active.id, ctx.sessionId, locale);
      },
    });
  }

  private bindSourcesTool(ctx: HengToolContext) {
    return tool({
      name: 'bind_sources',
      description:
        '把已启用信源绑定到当前监控并激活。默认 mode=merge：与已有绑定做并集，分批 bind 不会冲掉先前列；仅当要丢掉已绑源时用 mode=replace 并传入最终全量 sourceIds。sourceId 须来自 recommend_sources 或已验收成功的 suggest_source。有足够相关候选时争取 10～20 个，质量优先；外寻后仍不够就只绑相关源（可少于 10）并在收尾说明。禁止用跑题源凑数，但相关的 TechCrunch/通讯社等媒体可作参考源。硬源不足时不要直接调用本工具凑数，应先 web_search（含 RSS/feed 语义）+ suggest_source。若有被追踪主体本人/官方一手账号或官方主源（尤其 activity 模式），必须通过 primarySourceIds 显式指定为主源（可含先前已绑源以升级角色）；切勿把 Commentary/Repost/Archive、sitemap、帮助中心/FAQ 等放进 primarySourceIds。返回 bound 与 sourceCoverageStatus；weak/no_sources 时收尾必须说明覆盖偏弱。绑完必须立刻调用 organize_baseline，不要等后台补嵌入。',
      // Zod schema must use agents strict branch; missing defaults hit NonStrict / missing strict
      strict: true,
      parameters: z.object({
        sourceIds: z.array(z.string()).min(1).max(25),
        primarySourceIds: z
          .array(z.string())
          .max(8)
          .optional()
          .describe(
            '显式指定为 primary_subject_feed 的本人/官方一手源 ID（须出现在最终绑定集中；merge 时可指向先前已绑源以升级为主源；不要填转载号、媒体源、sitemap 或帮助中心/FAQ）',
          ),
        mode: z
          .enum(['merge', 'replace'])
          .optional()
          .describe(
            'merge（默认）= 与已有绑定并集；replace = 整表替换为本次 sourceIds（会丢掉未再次传入的已绑源）',
          ),
        trackMode: z.enum(MONITOR_TRACK_MODES).optional(),
        notifyPolicy: z.enum(MONITOR_NOTIFY_POLICIES).optional(),
      }),
      execute: async ({ sourceIds, primarySourceIds, mode, trackMode, notifyPolicy }) => {
        const active = await this.requireActiveMonitor(ctx);
        if (active.ok === false) return { ok: false, error: active.error };
        const ids = sourceIds
          .map((id) => id.trim())
          .filter((id) => Types.ObjectId.isValid(id))
          .slice(0, 20);
        if (!ids.length) return { ok: false, error: 'no_valid_source_ids' };
        const primaryIds = (primarySourceIds ?? [])
          .map((id) => id.trim())
          .filter((id) => Types.ObjectId.isValid(id));

        let result: Awaited<
          ReturnType<typeof this.monitors.activateBoundSources>
        >;
        try {
          result = await this.monitors.activateBoundSources({
            monitorId: active.id,
            userId: ctx.userId,
            sourceIds: ids,
            primarySourceIds: primaryIds,
            mode,
            trackMode,
            notifyPolicy,
          });
        } catch (error) {
          const code =
            error instanceof BadRequestException
              ? String(error.message || 'activate_failed')
              : error instanceof Error
                ? error.message
                : 'activate_failed';
          return {
            ok: false,
            error: code.includes('monitor_invalid_or_disabled_source')
              ? 'monitor_invalid_or_disabled_source'
              : code.slice(0, 200),
          };
        }
        if (!result.ok) {
          return { ok: false, error: result.error ?? 'activate_failed' };
        }
        const sources = await this.sourceModel
          .find({
            _id: { $in: result.boundSourceIds.map((id) => new Types.ObjectId(id)) },
          })
          .select({ _id: 1, displayName: 1, kind: 1, avatarKey: 1 })
          .lean()
          .exec();
        const byId = new Map(sources.map((s) => [String(s._id), s]));
        const sourceCoverageStatus = result.sourceCoverageStatus ?? 'ready';
        return {
          ok: true,
          mode: result.mode,
          reindexEnqueued: result.reindexEnqueued,
          baseline: 'pending',
          next: 'organize_baseline',
          sourceCoverageStatus,
          demotedPrimarySourceIds: result.demotedPrimarySourceIds ?? [],
          coverageNote:
            sourceCoverageStatus === 'ready'
              ? 'coverage_ready'
              : 'coverage_weak_or_empty',
          addedSourceIds: result.addedSourceIds,
          bound: result.boundSourceIds.map((id) => {
            const s = byId.get(id);
            const avatarKey = String(
              (s as { avatarKey?: string | null } | undefined)?.avatarKey ?? '',
            ).trim();
            return {
              sourceId: id,
              displayName: String(s?.displayName ?? ''),
              kind: String(s?.kind ?? ''),
              avatarUrl:
                avatarKey && this.storage.isEnabled()
                  ? this.storage.publicUrl(avatarKey)
                  : '',
            };
          }),
        };
      },
    });
  }

  private suggestSourceTool(ctx: HengToolContext) {
    return tool({
      name: 'suggest_source',
      description:
        '外寻并验收一条信源：官方 RSS（仅页内 alternate 发现，不瞎猜 /feed）、官方 HTML 公告/通知列表/文章等页（自动生成 CSS 选择器并试采）、sitemap、或 X 账号。验收通过后自动启用进入全局池，可立刻 bind_sources。一手硬源不足时：应先 web_search 再对本工具传入找到的 URL/账号。禁止 Google News 等聚合搜索 RSS；不要建议内网地址。池内已有且 recommend 已覆盖的不要重复 suggest。优先传具体栏目/通知列表/文章等内容具有一定规范格式的 URL，而非巨型首页。sitemap 勿作 primary。不要传政策截止日期表/合规日历或只有生效·截止日没有发布时间的页——验收会拒。若返回 previously_rejected / rejected_junk_url / no_items_in_feed，不要换后缀重试同一站。',
      parameters: z.object({
        url: z.string().min(8).max(2048).optional(),
        xScreenName: z.string().min(1).max(64).optional(),
        displayName: z.string().min(1).max(120),
        note: z.string().max(400).optional(),
      }),
      execute: async (input) => {
        const active = await this.requireActiveMonitor(ctx);
        if (active.ok === false) return { ok: false, error: active.error };
        if (!input.url?.trim() && !input.xScreenName?.trim()) {
          return { ok: false, error: 'url_or_xScreenName_required' };
        }
        const created = await this.sources.createSuggested({
          url: input.url,
          xScreenName: input.xScreenName,
          displayName: input.displayName,
          note: input.note,
          monitorId: active.id,
          sessionId: ctx.sessionId,
        });
        return created;
      },
    });
  }
}
