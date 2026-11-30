import { Injectable } from '@nestjs/common';
import { LlmRouterService } from '../llm/llm-router.service';
import { LoggerService } from '../logger';
import {
  DEFAULT_PROFILE_EXCLUSIONS,
  SOURCE_PROFILE_SOURCE_ROLES,
  buildDefaultCoverage,
  buildSuggestedSocialSourceProfile,
  normalizeSourceProfile,
  type SourceProfileSourceRole,
  type SuggestedSourceProfile,
} from './source-profile';
import {
  filterContentLanguages,
  filterContentTypes,
  filterGeoMarkets,
  filterIndustries,
  filterTopics,
  filterVerticals,
  isAudienceSlug,
  isUpdateCadence,
  taxonomyPromptLines,
} from './source-profile-taxonomy';

type LlmSocialProfileEnrich = {
  tags?: unknown;
  geoMarkets?: unknown;
  verticals?: unknown;
  industries?: unknown;
  languages?: unknown;
  contentTypes?: unknown;
  topics?: unknown;
  updateCadence?: unknown;
  audience?: unknown;
  sourceRole?: unknown;
  coverage?: unknown;
};

function parseStringList(value: unknown, max = 12): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const t = item.trim();
    if (!t) continue;
    out.push(t.slice(0, 64));
    if (out.length >= max) break;
  }
  return out;
}

function parseSourceRole(value: unknown): SourceProfileSourceRole | undefined {
  if (typeof value !== 'string') return undefined;
  const role = value.trim() as SourceProfileSourceRole;
  return SOURCE_PROFILE_SOURCE_ROLES.includes(role) ? role : undefined;
}

@Injectable()
export class SocialSourceProfileEnrichmentService {
  private readonly logger: ReturnType<LoggerService['createLogger']>;

  constructor(
    private readonly llmRouter: LlmRouterService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(SocialSourceProfileEnrichmentService.name);
  }

  async suggestProfile(input: {
    platform: string;
    displayName: string;
    screenName: string;
    bio?: string;
  }): Promise<SuggestedSourceProfile> {
    const base = buildSuggestedSocialSourceProfile(input);
    const bio = (input.bio ?? '').trim();
    if (bio.length < 12) return base;

    const llmPatch = await this.tryLlmEnrich(input);
    if (!llmPatch) return base;

    const merged = normalizeSourceProfile(
      {
        ...base,
        ...llmPatch,
        summary: base.summary,
        exclusions: base.exclusions,
      },
      { updatedAt: null },
    );
    return {
      summary: merged.summary,
      coverage: merged.coverage,
      exclusions: merged.exclusions,
      tags: merged.tags,
      geoMarkets: merged.geoMarkets,
      verticals: merged.verticals,
      industries: merged.industries,
      languages: merged.languages,
      contentTypes: merged.contentTypes,
      topics: merged.topics,
      updateCadence: merged.updateCadence,
      audience: merged.audience,
      sourceRole: merged.sourceRole,
    };
  }

  private async tryLlmEnrich(input: {
    platform: string;
    displayName: string;
    screenName: string;
    bio?: string;
  }): Promise<Partial<SuggestedSourceProfile> | null> {
    const ready = await this.llmRouter.isTaskReady('socialSourceProfile');
    if (!ready) return null;

    const system = `你是信源画像标注助手。只输出合法 JSON，不要 markdown。
根据社交平台账号信息，推断该账号作为情报监控信源时的画像字段。
输出格式：
{"tags":["主题标签"],"geoMarkets":["市场代码"],"verticals":["垂直 slug"],"industries":["行业 slug"],"languages":["BCP47"],"contentTypes":["内容类型 slug"],"topics":["可选专题"],"updateCadence":"更新频率","audience":"受众","sourceRole":"media|individual|company|government|community|other","coverage":"覆盖范围，80～200字"}
受控词表：
${taxonomyPromptLines()}
要求：
1. tags 2～8 项，简洁，与账号实际领域相关。
2. 其余 slug 字段只能从受控词表选取。
3. sourceRole 按账号性质选择；个人 KOL 用 individual，媒体号 media，企业官方 company。
4. coverage 说明该账号发布内容的覆盖范围，用于监控选源。`;

    const user = JSON.stringify({
      platform: input.platform,
      displayName: input.displayName,
      screenName: input.screenName,
      bio: input.bio ?? '',
    });

    try {
      const { data } = await this.llmRouter.completeJsonForTask<LlmSocialProfileEnrich>(
        'socialSourceProfile',
        system,
        user,
        { invocationContext: 'internal' },
        { schemaKey: 'socialSourceProfile' },
      );
      const coverage =
        typeof data.coverage === 'string' && data.coverage.trim()
          ? data.coverage.trim().slice(0, 2000)
          : undefined;
      const updateCadence =
        typeof data.updateCadence === 'string' && isUpdateCadence(data.updateCadence)
          ? data.updateCadence
          : undefined;
      const audience =
        typeof data.audience === 'string' && isAudienceSlug(data.audience) ? data.audience : undefined;
      return {
        tags: parseStringList(data.tags),
        geoMarkets: filterGeoMarkets(data.geoMarkets),
        verticals: filterVerticals(data.verticals),
        industries: filterIndustries(data.industries),
        languages: filterContentLanguages(data.languages),
        contentTypes: filterContentTypes(data.contentTypes),
        topics: filterTopics(data.topics),
        ...(updateCadence ? { updateCadence } : {}),
        ...(audience ? { audience } : {}),
        sourceRole: parseSourceRole(data.sourceRole),
        ...(coverage ? { coverage: buildDefaultCoverage(coverage) } : {}),
        exclusions: DEFAULT_PROFILE_EXCLUSIONS,
      };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.warn(`social_profile_llm_enrich_failed screenName=${input.screenName}: ${msg}`);
      return null;
    }
  }
}
