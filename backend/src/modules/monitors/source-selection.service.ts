import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Source, SourceDocument } from '../sources/schemas/source.schema';
import { normalizeSourceProfile, type SourceProfilePayload } from '../sources/source-profile';
import { VectorStoreService } from '../vector-store/vector-store.service';
import type { ScoredFeedHit } from '../vector-store/vector-store.types';
import { textHardHitsCoreEntities } from '../intel-agent/alert/admission.util';
import { LoggerService } from '../logger';
import type { SupportedLocale } from '../../common/utils/locale.utils';
import type { MonitorTrackMode } from './monitor-track.types';

export type SourceSelectionIntent = {
  description: string;
  keywords: string[];
  entities: string[];
  tags: string[];
  geoMarkets: string[];
  verticals: string[];
  industries: string[];
  languages: string[];
  contentTypes: string[];
  sourceRoles: string[];
  updateCadences: string[];
  audiences: string[];
  /** 监控 owner 的界面语言：用于对信源语言/地域做加权（不过滤，跨语种话题仍可召回外文源） */
  userLocale?: SupportedLocale;
};

/**
 * 泛标签：几乎每个大类信源都会带，单独命中不构成「与该话题相关」的证据。
 * 不参与结构化召回的 $in，打分时权重压到普通标签的 2/9。
 */
const GENERIC_SOURCE_TAGS = new Set<string>(
  [
    'news', 'politics', 'policy', 'government', 'economy', 'business', 'finance', 'technology', 'tech',
    'science', 'society', 'international', 'world', 'culture', 'health', 'education', 'sports', 'market',
    'industry', 'company', 'ai', 'internet', 'china', 'us', 'usa', 'america', 'europe', 'asia', 'global',
    '新闻', '政治', '政策', '政府', '经济', '商业', '财经', '科技', '技术', '科学', '社会', '国际', '世界',
    '文化', '健康', '教育', '体育', '市场', '行业', '企业', '公司', '人工智能', '互联网', '中国', '美国',
    '欧洲', '亚洲', '全球', '时政', '要闻', '综合',
  ].map((t) => t.toLowerCase()),
);

function isGenericTag(tag: string): boolean {
  return GENERIC_SOURCE_TAGS.has(tag.trim().toLowerCase());
}

/** 运营绑源建议用的召回上限（不再走平台设置） */
const SOURCE_SEMANTIC_CANDIDATE_LIMIT = 300;
const SOURCE_STRUCTURED_CANDIDATE_LIMIT = 300;
const SOURCE_SEMANTIC_THRESHOLD = 0.28;
const SOURCE_BEHAVIOR_LOOKBACK_HOURS = 720;
const SOURCE_BEHAVIOR_ITEM_LIMIT = 400;
const SOURCE_BEHAVIOR_ITEM_THRESHOLD = 0.4;
const SOURCE_BEHAVIOR_MIN_HITS = 3;
const SOURCE_BEHAVIOR_MIN_AVG_SCORE = 0.42;
const SOURCE_BEHAVIOR_CANDIDATE_LIMIT = 100;

/** 用户界面语言 → 优先的内容语言 / 地域市场（与 source-profile-taxonomy 的 slug 对齐） */
const LOCALE_PREFERENCE: Record<SupportedLocale, { languages: string[]; geoMarkets: string[] }> = {
  'zh-CN': { languages: ['zh-CN', 'zh-TW'], geoMarkets: ['cn', 'hk-mo', 'tw'] },
  en: { languages: ['en'], geoMarkets: ['us', 'uk', 'eu', 'au-nz', 'global'] },
  ja: { languages: ['ja'], geoMarkets: ['jp'] },
  ko: { languages: ['ko'], geoMarkets: ['kr'] },
};

export type SourceCandidateForLlm = {
  id: string;
  displayName: string;
  kind: string;
  score: number;
  profile: {
    summary: string;
    coverage: string;
    exclusions: string;
    tags: string[];
    geoMarkets: string[];
    verticals: string[];
    industries: string[];
    languages: string[];
    contentTypes: string[];
    updateCadence: string;
    audience: string;
    sourceRole: string;
  };
  /** 软行为：近期与该监控向量高相关的（去重后）命中条目数 */
  recentTopicHits?: number;
  /** 软行为：上述命中条目的平均余弦分（0～1） */
  recentTopicAvgScore?: number;
  /** 软行为：命中条目的样例标题（供 LLM 判断，可能仅品类相近） */
  sampleMatchedTitles?: string[];
  /** 硬行为：样例/命中标题硬撞监控 entities 的条数；>0 才可强绑或阻断 Google 兜底 */
  recentTopicEntityHits?: number;
  /** 硬行为：标题含实体名的样例 */
  entityMatchedTitles?: string[];
};

/** 单信源的行为证据聚合（按 clusterId 去重后统计） */
export type SourceBehaviorEvidence = {
  hitCount: number;
  avgScore: number;
  sampleTitles: string[];
  /** 标题硬撞 entities 的命中数（不含泛关键词，避免「电影」等误伤） */
  hardHitCount: number;
  hardSampleTitles: string[];
};

export type CollectBehaviorCandidatesOpts = {
  /** 硬行为只撞 entities，不把 keywords 算进去 */
  entities?: string[] | null;
};

function notDeletedFilter(): Record<string, unknown> {
  return { $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }] };
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeToken(value: string): string {
  return value.trim().toLowerCase();
}

function compactText(value: string, max: number): string {
  const t = value.trim();
  return t.length <= max ? t : `${t.slice(0, max)}…`;
}

function uniqueStrings(values: string[], max = 40): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const t = value.trim();
    if (!t) continue;
    const key = normalizeToken(t);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
    if (out.length >= max) break;
  }
  return out;
}

function overlapCount(values: string[], desired: Set<string>): number {
  let count = 0;
  for (const value of values) {
    if (desired.has(normalizeToken(value))) count += 1;
  }
  return count;
}

@Injectable()
export class SourceSelectionService {
  private readonly logger: LoggerService;

  constructor(
    @InjectModel(Source.name) private readonly sourceModel: Model<SourceDocument>,
    private readonly vectorStore: VectorStoreService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(SourceSelectionService.name);
  }

  private semanticLimit(): number {
    return SOURCE_SEMANTIC_CANDIDATE_LIMIT;
  }

  private structuredLimit(): number {
    return SOURCE_STRUCTURED_CANDIDATE_LIMIT;
  }

  private semanticThreshold(): number {
    return SOURCE_SEMANTIC_THRESHOLD;
  }

  /**
   * 结构化召回只用「能说明与话题相关」的维度：具体标签、垂类、行业、角色、名称/摘要文本命中。
   * 地域 / 语言 / 内容类型 / 更新频率 / 受众单独命中过泛（如 geo=cn 会召回全部中文源），
   * 不再作为召回条件，仅在 scoreDoc 里参与加权。
   */
  private buildStructuredFilter(intent: SourceSelectionIntent): Record<string, unknown> | null {
    const or: Record<string, unknown>[] = [];
    const tags = uniqueStrings([...intent.tags, ...intent.keywords, ...intent.entities], 60).filter(
      (t) => !isGenericTag(t),
    );
    if (tags.length) or.push({ 'sourceProfile.tags': { $in: tags } });
    if (intent.verticals.length) {
      or.push({ 'sourceProfile.verticals': { $in: uniqueStrings(intent.verticals) } });
    }
    if (intent.industries.length) or.push({ 'sourceProfile.industries': { $in: uniqueStrings(intent.industries) } });
    if (intent.sourceRoles.length) or.push({ 'sourceProfile.sourceRole': { $in: uniqueStrings(intent.sourceRoles) } });

    const textTerms = uniqueStrings([...intent.keywords, ...intent.entities], 12).filter((term) => term.length >= 2);
    for (const term of textTerms) {
      const regex = { $regex: escapeRegex(term), $options: 'i' };
      or.push({ displayName: regex });
      or.push({ 'sourceProfile.summary': regex });
      or.push({ 'sourceProfile.coverage': regex });
    }

    if (!or.length) return null;
    return {
      enabled: true,
      $and: [notDeletedFilter(), { $or: or }],
    };
  }

  private scoreDoc(
    doc: Record<string, unknown>,
    semanticScore: number,
    intent: SourceSelectionIntent,
    behavior?: SourceBehaviorEvidence,
  ): SourceCandidateForLlm {
    const profile = normalizeSourceProfile(doc.sourceProfile as SourceProfilePayload, { updatedAt: null });
    const allDesiredTags = uniqueStrings([...intent.tags, ...intent.keywords, ...intent.entities], 80);
    const desiredTags = new Set(allDesiredTags.filter((t) => !isGenericTag(t)).map(normalizeToken));
    const desiredGenericTags = new Set(allDesiredTags.filter(isGenericTag).map(normalizeToken));
    const desiredGeo = new Set(uniqueStrings(intent.geoMarkets).map(normalizeToken));
    const desiredVerticals = new Set(uniqueStrings(intent.verticals).map(normalizeToken));
    const desiredIndustries = new Set(uniqueStrings(intent.industries).map(normalizeToken));
    const desiredLanguages = new Set(uniqueStrings(intent.languages).map(normalizeToken));
    const desiredContentTypes = new Set(uniqueStrings(intent.contentTypes).map(normalizeToken));
    const desiredRoles = new Set(uniqueStrings(intent.sourceRoles).map(normalizeToken));
    const desiredCadences = new Set(uniqueStrings(intent.updateCadences).map(normalizeToken));
    const desiredAudiences = new Set(uniqueStrings(intent.audiences).map(normalizeToken));

    // 用户界面语言偏好：加权而非过滤；话题自带 languages 时两者取并集
    const pref = intent.userLocale ? LOCALE_PREFERENCE[intent.userLocale] : null;
    const preferredLanguages = new Set(pref?.languages.map(normalizeToken) ?? []);
    const preferredGeo = new Set(pref?.geoMarkets.map(normalizeToken) ?? []);
    const acceptableLanguages = new Set([...desiredLanguages, ...preferredLanguages]);
    // 信源明确声明了语言，却与话题语言和用户语言都不沾边 → 软惩罚（跨语种话题仍可由语义/行为分抬回）
    const languageMismatch =
      profile.languages.length > 0 &&
      acceptableLanguages.size > 0 &&
      overlapCount(profile.languages, acceptableLanguages) === 0;

    const text = `${doc.displayName ?? ''}\n${profile.summary}\n${profile.coverage}`.toLowerCase();
    const textHits = uniqueStrings([...intent.keywords, ...intent.entities], 20).filter((term) =>
      text.includes(term.toLowerCase()),
    ).length;

    const structureBoost =
      overlapCount(profile.tags, desiredTags) * 9 +
      overlapCount(profile.tags, desiredGenericTags) * 2 +
      overlapCount(profile.verticals, desiredVerticals) * 8 +
      overlapCount(profile.geoMarkets, desiredGeo) * 7 +
      overlapCount(profile.geoMarkets, preferredGeo) * 4 +
      overlapCount(profile.industries, desiredIndustries) * 6 +
      overlapCount(profile.contentTypes, desiredContentTypes) * 4 +
      overlapCount(profile.languages, desiredLanguages) * 3 +
      overlapCount(profile.languages, preferredLanguages) * 5 +
      (languageMismatch ? -15 : 0) +
      (desiredCadences.has(normalizeToken(profile.updateCadence)) ? 3 : 0) +
      (desiredAudiences.has(normalizeToken(profile.audience)) ? 2 : 0) +
      (desiredRoles.has(normalizeToken(profile.sourceRole)) ? 8 : 0) +
      textHits * 2;

    // 有行为：行为主导分（召回向）；无行为：语义 + 结构化，供回退段区分。
    const score = behavior
      ? behavior.avgScore * 120 +
        behavior.hitCount * 8 +
        semanticScore * 15 +
        structureBoost * 0.45
      : semanticScore * 100 + structureBoost;

    return {
      id: String(doc._id),
      displayName: String(doc.displayName ?? ''),
      kind: String(doc.kind ?? ''),
      score: Math.round(score * 1000) / 1000,
      profile: {
        summary: compactText(profile.summary, 240),
        coverage: compactText(profile.coverage, 240),
        exclusions: compactText(profile.exclusions, 160),
        tags: profile.tags.slice(0, 12),
        geoMarkets: profile.geoMarkets.slice(0, 6),
        verticals: profile.verticals.slice(0, 6),
        industries: profile.industries.slice(0, 8),
        languages: profile.languages.slice(0, 6),
        contentTypes: profile.contentTypes.slice(0, 8),
        updateCadence: profile.updateCadence,
        audience: profile.audience,
        sourceRole: profile.sourceRole,
      },
      ...(behavior
        ? {
            recentTopicHits: behavior.hitCount,
            recentTopicAvgScore: Math.round(behavior.avgScore * 1000) / 1000,
            sampleMatchedTitles: behavior.sampleTitles,
            ...(behavior.hardHitCount > 0
              ? {
                  recentTopicEntityHits: behavior.hardHitCount,
                  entityMatchedTitles: behavior.hardSampleTitles,
                }
              : {}),
          }
        : {}),
    };
  }

  /**
   * 召回向 diversify：放宽 kind/role 上限，减少同垂类真相关源被裁掉。
   * @param relaxed true = 回退段用更松配额
   */
  private diversify(
    candidates: SourceCandidateForLlm[],
    limit: number,
    relaxed = false,
  ): SourceCandidateForLlm[] {
    const sorted = [...candidates].sort(
      (a, b) => b.score - a.score || a.displayName.localeCompare(b.displayName),
    );
    const selected: SourceCandidateForLlm[] = [];
    const byRole = new Map<string, number>();
    const byKind = new Map<string, number>();
    const roleLimit = Math.max(4, Math.ceil(limit * (relaxed ? 0.6 : 0.5)));
    const kindLimit = Math.max(8, Math.ceil(limit * (relaxed ? 0.9 : 0.8)));

    for (const item of sorted) {
      const role = item.profile.sourceRole || 'other';
      const roleCount = byRole.get(role) ?? 0;
      const kindCount = byKind.get(item.kind) ?? 0;
      if (roleCount >= roleLimit || kindCount >= kindLimit) continue;
      selected.push(item);
      byRole.set(role, roleCount + 1);
      byKind.set(item.kind, kindCount + 1);
      if (selected.length >= limit) return selected;
    }

    const selectedIds = new Set(selected.map((item) => item.id));
    for (const item of sorted) {
      if (selectedIds.has(item.id)) continue;
      selected.push(item);
      if (selected.length >= limit) break;
    }
    return selected;
  }

  /**
   * Catalog 两段组装（召回向）：
   * 1) 行为源优先入模，配额约 45%（有多少进多少，不超过配额）；
   * 2) 剩余槽位先填无行为的语义/结构化源，仍有空则继续塞剩余行为源（少漏）。
   */
  private assembleCatalog(
    candidates: SourceCandidateForLlm[],
    limit: number,
  ): SourceCandidateForLlm[] {
    if (limit <= 0 || candidates.length === 0) return [];
    const withBehavior = candidates
      .filter((c) => typeof c.recentTopicHits === 'number' && (c.recentTopicHits ?? 0) > 0)
      .sort(
        (a, b) =>
          (b.recentTopicAvgScore ?? 0) - (a.recentTopicAvgScore ?? 0) ||
          (b.recentTopicHits ?? 0) - (a.recentTopicHits ?? 0) ||
          b.score - a.score ||
          a.displayName.localeCompare(b.displayName),
      );
    const withoutBehavior = candidates
      .filter((c) => !(typeof c.recentTopicHits === 'number' && (c.recentTopicHits ?? 0) > 0))
      .sort(
        (a, b) => b.score - a.score || a.displayName.localeCompare(b.displayName),
      );

    const behaviorQuota = Math.max(1, Math.floor(limit * 0.45));
    const selected: SourceCandidateForLlm[] = [];
    const seen = new Set<string>();

    for (const item of withBehavior) {
      if (selected.length >= behaviorQuota || selected.length >= limit) break;
      selected.push(item);
      seen.add(item.id);
    }

    const remaining = limit - selected.length;
    if (remaining > 0) {
      const fallback = this.diversify(
        withoutBehavior.filter((c) => !seen.has(c.id)),
        remaining,
        true,
      );
      for (const item of fallback) {
        if (seen.has(item.id)) continue;
        selected.push(item);
        seen.add(item.id);
        if (selected.length >= limit) break;
      }
    }

    // 召回：槽位未满时继续纳入剩余行为源
    if (selected.length < limit) {
      for (const item of withBehavior) {
        if (seen.has(item.id)) continue;
        selected.push(item);
        seen.add(item.id);
        if (selected.length >= limit) break;
      }
    }

    return selected;
  }

  /**
   * 按追踪模式重排候选：activity 优先主体/实体硬撞与社交账号，避免仅按「报道相关度」灌满媒体源。
   * state_change / threshold 保持 selectCandidates 的行为优先顺序。
   */
  rankForTrackMode(
    candidates: SourceCandidateForLlm[],
    trackMode: MonitorTrackMode,
    entities: string[] = [],
  ): SourceCandidateForLlm[] {
    if (trackMode !== 'activity' || candidates.length <= 1) return candidates;
    const entityTokens = uniqueStrings(
      entities.flatMap((e) => e.split(/[\s,，、/|]+/)),
      40,
    ).filter((e) => e.length >= 2);
    const nameHitsEntity = (c: SourceCandidateForLlm): boolean => {
      if (!entityTokens.length) return false;
      const name = c.displayName.toLowerCase();
      return entityTokens.some((e) => name.includes(e.toLowerCase()));
    };
    return [...candidates].sort((a, b) => {
      const aEntity = a.recentTopicEntityHits ?? 0;
      const bEntity = b.recentTopicEntityHits ?? 0;
      if (bEntity !== aEntity) return bEntity - aEntity;
      const aSubject = a.kind === 'social' && nameHitsEntity(a) ? 1 : 0;
      const bSubject = b.kind === 'social' && nameHitsEntity(b) ? 1 : 0;
      if (bSubject !== aSubject) return bSubject - aSubject;
      const aName = nameHitsEntity(a) ? 1 : 0;
      const bName = nameHitsEntity(b) ? 1 : 0;
      if (bName !== aName) return bName - aName;
      const aHits = a.recentTopicHits ?? 0;
      const bHits = b.recentTopicHits ?? 0;
      if (bHits !== aHits) return bHits - aHits;
      return b.score - a.score || a.displayName.localeCompare(b.displayName);
    });
  }

  /**
   * 行为证据召回：用监控向量在全库时间窗内检索真实高相关条目，
   * 按 clusterId 去重后按 sourceId 聚合命中数/均分，过精度门槛后返回。
   * 软行为 = 向量近邻；硬行为 = 命中标题硬撞 entities（用于强绑 / 阻断 Google 兜底）。
   * 供衡 recommend_sources 与运营绑源建议复用；不触碰 item.ready 热路径。
   */
  async collectBehaviorCandidates(
    monitorVector: number[] | undefined,
    additionalVectors: number[][] = [],
    opts?: CollectBehaviorCandidatesOpts,
  ): Promise<Map<string, SourceBehaviorEvidence>> {
    const out = new Map<string, SourceBehaviorEvidence>();
    const vectors = [monitorVector, ...additionalVectors]
      .filter((vector): vector is number[] => Array.isArray(vector) && vector.length > 0)
      .slice(0, 6);
    if (!vectors.length) return out;

    const entities = opts?.entities ?? [];
    const now = Date.now();
    const startMs = now - SOURCE_BEHAVIOR_LOOKBACK_HOURS * 3_600_000;
    let hits: ScoredFeedHit[];
    try {
      const searches = await Promise.all(
        vectors.map((vector) =>
          this.vectorStore.searchFeedItemsByMonitorVectorGlobal(
            vector,
            startMs,
            now,
            SOURCE_BEHAVIOR_ITEM_LIMIT,
            SOURCE_BEHAVIOR_ITEM_THRESHOLD,
          ),
        ),
      );
      hits = searches.flat();
    } catch (err) {
      this.logger.warn(
        `event=behavior_candidates_failed err=${err instanceof Error ? err.message : String(err)}`,
      );
      return out;
    }
    if (!hits.length) return out;

    // 1) 按 clusterId 去重（每簇留最高分），避免爆款多镜像放大命中数
    const bestByCluster = new Map<string, ScoredFeedHit>();
    const deduped: ScoredFeedHit[] = [];
    for (const hit of hits) {
      const clusterId = hit.payload?.clusterId;
      if (!clusterId) {
        deduped.push(hit);
        continue;
      }
      const prev = bestByCluster.get(clusterId);
      if (!prev || hit.score > prev.score) bestByCluster.set(clusterId, hit);
    }
    for (const hit of bestByCluster.values()) deduped.push(hit);

    // 2) 按 sourceId 聚合命中数、分数、样例标题；并统计实体硬撞
    const agg = new Map<
      string,
      { scores: number[]; titles: string[]; hardHitCount: number; hardTitles: string[] }
    >();
    for (const hit of deduped) {
      const sourceId = hit.payload?.sourceId;
      if (!sourceId) continue;
      const cur = agg.get(sourceId) ?? {
        scores: [],
        titles: [],
        hardHitCount: 0,
        hardTitles: [],
      };
      cur.scores.push(hit.score);
      const title = hit.payload?.title?.trim() ?? '';
      if (title && cur.titles.length < 3) cur.titles.push(title);
      if (title && entities.length > 0 && textHardHitsCoreEntities(title, entities)) {
        cur.hardHitCount += 1;
        if (cur.hardTitles.length < 3) cur.hardTitles.push(title);
      }
      agg.set(sourceId, cur);
    }

    // 3) Catalog 弱门槛（低于 force-bind）：略放宽命中数/均分，少漏已有相关报道的源
    const catalogMinHits = Math.max(1, SOURCE_BEHAVIOR_MIN_HITS - 1);
    const catalogMinAvg = Math.max(0, SOURCE_BEHAVIOR_MIN_AVG_SCORE - 0.05);
    const rows: Array<{ sourceId: string } & SourceBehaviorEvidence> = [];
    for (const [sourceId, v] of agg) {
      const hitCount = v.scores.length;
      const avgScore = v.scores.reduce((a, b) => a + b, 0) / hitCount;
      if (hitCount >= catalogMinHits && avgScore >= catalogMinAvg) {
        rows.push({
          sourceId,
          hitCount,
          avgScore,
          sampleTitles: v.titles,
          hardHitCount: v.hardHitCount,
          hardSampleTitles: v.hardTitles,
        });
      }
    }
    rows.sort((a, b) => b.avgScore - a.avgScore || b.hitCount - a.hitCount);
    for (const row of rows.slice(0, SOURCE_BEHAVIOR_CANDIDATE_LIMIT)) {
      out.set(row.sourceId, {
        hitCount: row.hitCount,
        avgScore: row.avgScore,
        sampleTitles: row.sampleTitles,
        hardHitCount: row.hardHitCount,
        hardSampleTitles: row.hardSampleTitles,
      });
    }
    return out;
  }

  async selectCandidates(params: {
    intent: SourceSelectionIntent;
    queryVector: number[];
    /** 监控话题向量：用于「行为证据」召回（可选，缺省则退化为纯 profile 选源） */
    monitorVector?: number[];
    limit: number;
  }): Promise<SourceCandidateForLlm[]> {
    const semanticHits = await this.vectorStore.searchSourceProfilesByVector(
      params.queryVector,
      this.semanticLimit(),
      this.semanticThreshold(),
    );
    const semanticScoreById = new Map(semanticHits.map((hit) => [hit.sourceId, hit.score]));
    const ids = new Set(semanticHits.map((hit) => hit.sourceId).filter((id) => Types.ObjectId.isValid(id)));

    const structuredFilter = this.buildStructuredFilter(params.intent);
    if (structuredFilter) {
      const structured = await this.sourceModel
        .find(structuredFilter)
        .sort({ sortOrder: 1, displayName: 1 })
        .limit(this.structuredLimit())
        .select({ _id: 1 })
        .lean()
        .exec();
      for (const row of structured) ids.add(String(row._id));
    }

    // 行为候选：并入 semantic ∪ structured 候选集（传入 entities 以区分软/硬行为）
    const behaviorById = await this.collectBehaviorCandidates(params.monitorVector, [], {
      entities: params.intent.entities,
    });
    for (const sourceId of behaviorById.keys()) {
      if (Types.ObjectId.isValid(sourceId)) ids.add(sourceId);
    }

    const objectIds = [...ids].filter((id) => Types.ObjectId.isValid(id)).map((id) => new Types.ObjectId(id));
    if (!objectIds.length) return [];

    const docs = await this.sourceModel
      .find({ _id: { $in: objectIds }, enabled: true, ...notDeletedFilter() })
      .select({ _id: 1, kind: 1, displayName: 1, sourceProfile: 1 })
      .lean()
      .exec();

    const candidates = docs.map((doc) =>
      this.scoreDoc(
        doc as Record<string, unknown>,
        semanticScoreById.get(String(doc._id)) ?? 0,
        params.intent,
        behaviorById.get(String(doc._id)),
      ),
    );
    const selected = this.assembleCatalog(candidates, params.limit);
    const behaviorInCatalog = selected.filter(
      (c) => typeof c.recentTopicHits === 'number' && (c.recentTopicHits ?? 0) > 0,
    ).length;
    const entityBackedInCatalog = selected.filter(
      (c) => (c.recentTopicEntityHits ?? 0) > 0,
    ).length;
    this.logger.debug(
      `event=source_candidates semantic=${semanticHits.length} behavior=${behaviorById.size} entityBacked=${[...behaviorById.values()].filter((b) => b.hardHitCount > 0).length} union=${ids.size} hydrated=${docs.length} selected=${selected.length} behaviorInCatalog=${behaviorInCatalog} entityBackedInCatalog=${entityBackedInCatalog}`,
    );
    return selected;
  }
}
