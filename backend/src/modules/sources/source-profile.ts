import type { SourceKind } from './source-kind';
import { SOURCE_KIND } from './source-kind';
import type { SocialPlatform } from './social-platform';
import {
  filterContentLanguages,
  filterContentTypes,
  filterGeoMarkets,
  filterIndustries,
  filterTopics,
  filterVerticals,
  isAudienceSlug,
  isUpdateCadence,
  type AudienceSlug,
  type ContentLanguage,
  type ContentTypeSlug,
  type GeoMarket,
  type IndustrySlug,
  type UpdateCadence,
} from './source-profile-taxonomy';

export const SOURCE_PROFILE_SOURCE_ROLES = [
  'media',
  'individual',
  'company',
  'government',
  'community',
  'other',
] as const;

export type SourceProfileSourceRole = (typeof SOURCE_PROFILE_SOURCE_ROLES)[number];

export const SOURCE_PROFILE_CONFIDENCES = ['manual', 'auto', 'mixed'] as const;

export type SourceProfileConfidence = (typeof SOURCE_PROFILE_CONFIDENCES)[number];

export type SourceProfilePayload = {
  summary: string;
  coverage: string;
  exclusions: string;
  tags: string[];
  geoMarkets: GeoMarket[];
  verticals: string[];
  industries: IndustrySlug[];
  languages: ContentLanguage[];
  contentTypes: ContentTypeSlug[];
  topics: string[];
  updateCadence: UpdateCadence;
  audience: AudienceSlug;
  sourceRole: SourceProfileSourceRole;
  confidence: SourceProfileConfidence;
  updatedAt: Date | null;
};

type RawSourceProfile = Partial<{
  summary: unknown;
  coverage: unknown;
  exclusions: unknown;
  tags: unknown;
  geoMarkets: unknown;
  verticals: unknown;
  industries: unknown;
  languages: unknown;
  contentTypes: unknown;
  topics: unknown;
  updateCadence: unknown;
  audience: unknown;
  sourceRole: unknown;
  confidence: unknown;
}>;

const LIST_MAX_ITEMS = 24;
const LIST_MAX_CHARS = 64;

function trimText(value: unknown, maxChars: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxChars);
}

function normalizeFreeTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    const text = trimText(item, LIST_MAX_CHARS);
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length >= LIST_MAX_ITEMS) break;
  }
  return out;
}

function isSourceRole(value: unknown): value is SourceProfileSourceRole {
  return SOURCE_PROFILE_SOURCE_ROLES.includes(value as SourceProfileSourceRole);
}

function isConfidence(value: unknown): value is SourceProfileConfidence {
  return SOURCE_PROFILE_CONFIDENCES.includes(value as SourceProfileConfidence);
}

export const DEFAULT_PROFILE_EXCLUSIONS = '不适合作为与其覆盖领域无关主题的主信源。';

export function buildDefaultCoverage(summary: string): string {
  const s = trimText(summary, 2000);
  if (!s) return '';
  if (s.includes('适合用于相关主题监控')) return s;
  return `${s}，适合用于相关主题监控的候选信源。`;
}

export function normalizeSourceProfile(
  raw: RawSourceProfile | null | undefined,
  options: {
    fallbackSummary?: string;
    fallbackCoverage?: string;
    fallbackSourceRole?: SourceProfileSourceRole;
    fallbackConfidence?: SourceProfileConfidence;
    fallbackGeoMarkets?: GeoMarket[];
    fallbackVerticals?: string[];
    fallbackIndustries?: IndustrySlug[];
    fallbackLanguages?: ContentLanguage[];
    fallbackContentTypes?: ContentTypeSlug[];
    fallbackUpdateCadence?: UpdateCadence;
    fallbackAudience?: AudienceSlug;
    updatedAt?: Date | null;
  } = {},
): SourceProfilePayload {
  const fallbackSummary = trimText(options.fallbackSummary, 2000);
  const summary = trimText(raw?.summary, 2000) || fallbackSummary;
  const coverage = trimText(raw?.coverage, 2000) || trimText(options.fallbackCoverage, 2000);
  const exclusions = trimText(raw?.exclusions, 1000) || DEFAULT_PROFILE_EXCLUSIONS;
  const sourceRole = isSourceRole(raw?.sourceRole) ? raw.sourceRole : (options.fallbackSourceRole ?? 'other');
  const confidence = isConfidence(raw?.confidence) ? raw.confidence : (options.fallbackConfidence ?? 'manual');

  const geoMarkets = filterGeoMarkets(raw?.geoMarkets);
  const verticals = filterVerticals(raw?.verticals);
  const industries = filterIndustries(raw?.industries);
  const languages = filterContentLanguages(raw?.languages);
  const contentTypes = filterContentTypes(raw?.contentTypes);
  const topics = filterTopics(raw?.topics);

  const updateCadence =
    typeof raw?.updateCadence === 'string' && isUpdateCadence(raw.updateCadence)
      ? raw.updateCadence
      : (options.fallbackUpdateCadence ?? 'daily');

  const audience =
    typeof raw?.audience === 'string' && isAudienceSlug(raw.audience)
      ? raw.audience
      : (options.fallbackAudience ?? 'professional');

  return {
    summary,
    coverage: coverage || (summary ? buildDefaultCoverage(summary) : ''),
    exclusions,
    tags: normalizeFreeTags(raw?.tags),
    geoMarkets: geoMarkets.length ? geoMarkets : (options.fallbackGeoMarkets ?? ['global']),
    verticals: verticals.length ? verticals : (options.fallbackVerticals ?? ['news-media-journalism']),
    industries: industries.length ? industries : (options.fallbackIndustries ?? ['media']),
    languages: languages.length ? languages : (options.fallbackLanguages ?? ['en']),
    contentTypes: contentTypes.length ? contentTypes : (options.fallbackContentTypes ?? ['news']),
    topics,
    updateCadence,
    audience,
    sourceRole,
    confidence,
    updatedAt: options.updatedAt === undefined ? (summary || coverage ? new Date() : null) : options.updatedAt,
  };
}

export function buildSocialProfileSummary(input: {
  displayName: string;
  screenName: string;
  bio?: string;
}): string {
  const account = `${trimText(input.displayName, 200) || trimText(input.screenName, 64)}（@${trimText(input.screenName, 64)}）`;
  const bio = trimText(input.bio, 1000);
  if (bio) return `${account}的公开账号简介：${bio}`;
  return `${account}的社交平台账号信源，用于跟踪该账号发布的公开动态。`;
}

function inferLanguagesFromText(text: string): ContentLanguage[] {
  const t = text.trim();
  if (!t) return ['en'];
  const out: ContentLanguage[] = [];
  if (/[\u3400-\u9fff]/.test(t)) out.push('zh-CN');
  if (/[\u3040-\u30ff]/.test(t)) out.push('ja');
  if (/[\uac00-\ud7af]/.test(t)) out.push('ko');
  if (/[A-Za-z]/.test(t)) out.push('en');
  return out.length ? [...new Set(out)] : ['en'];
}

function extractHashtagTags(text: string): string[] {
  const matches = text.match(/#[\p{L}\p{N}_-]{1,48}/gu) ?? [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of matches) {
    const tag = raw.replace(/^#/, '').trim();
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
    if (out.length >= 12) break;
  }
  return out;
}

export type SuggestedSourceProfile = Pick<
  SourceProfilePayload,
  | 'summary'
  | 'coverage'
  | 'exclusions'
  | 'tags'
  | 'geoMarkets'
  | 'verticals'
  | 'industries'
  | 'languages'
  | 'contentTypes'
  | 'topics'
  | 'updateCadence'
  | 'audience'
  | 'sourceRole'
>;

export function buildSuggestedSocialSourceProfile(input: {
  displayName: string;
  screenName: string;
  bio?: string;
  geoMarkets?: GeoMarket[];
}): SuggestedSourceProfile {
  const summary = buildSocialProfileSummary(input);
  const bio = trimText(input.bio, 1000);
  const tags = extractHashtagTags(bio);
  const languages = inferLanguagesFromText(`${input.displayName} ${bio}`);
  return {
    summary,
    coverage: buildDefaultCoverage(summary),
    exclusions: DEFAULT_PROFILE_EXCLUSIONS,
    tags,
    geoMarkets: input.geoMarkets?.length ? input.geoMarkets : ['global'],
    verticals: ['internet-platforms'],
    industries: ['internet'],
    languages,
    contentTypes: ['personal-opinion'],
    topics: [],
    updateCadence: 'hourly',
    audience: 'professional',
    sourceRole: 'individual',
  };
}

export function defaultSourceProfileSummary(input: {
  kind: SourceKind;
  displayName: string;
  note?: string;
  social?: {
    platform?: SocialPlatform;
    screenName?: string;
    bio?: string;
  };
}): string {
  const displayName = trimText(input.displayName, 200);
  const note = trimText(input.note, 2000);
  if (note) return note;

  if (input.kind === SOURCE_KIND.SOCIAL && input.social) {
    const screenName = trimText(input.social.screenName, 64);
    const bio = trimText(input.social.bio, 1000);
    const account = screenName ? `${displayName || screenName}（@${screenName}）` : displayName;
    if (bio) {
      return `${account || '社交账号'}的公开账号简介：${bio}`;
    }
    return `${account || '社交账号'}的社交平台账号信源，用于跟踪该账号发布的公开动态。`;
  }

  if (displayName) {
    return `${displayName}信源，用于采集该来源发布的公开内容。`;
  }
  return '';
}

export function sourceProfileForLlm(profile: SourceProfilePayload | null | undefined, fallbackNote = '') {
  const p = normalizeSourceProfile(profile, { fallbackSummary: fallbackNote, updatedAt: null });
  return {
    summary: p.summary,
    coverage: p.coverage,
    exclusions: p.exclusions,
    tags: p.tags,
    geoMarkets: p.geoMarkets,
    verticals: p.verticals,
    industries: p.industries,
    languages: p.languages,
    contentTypes: p.contentTypes,
    topics: p.topics,
    updateCadence: p.updateCadence,
    audience: p.audience,
    sourceRole: p.sourceRole,
  };
}

export function buildSourceProfileText(input: {
  displayName: string;
  kind: string;
  profile: SourceProfilePayload;
  social?: {
    platform?: string;
    screenName?: string;
    bio?: string;
  } | null;
}): string {
  const { profile } = input;
  const parts = [
    `名称：${input.displayName}`,
    `类型：${input.kind}`,
    input.social?.platform ? `平台：${input.social.platform}` : '',
    input.social?.screenName ? `账号：@${input.social.screenName}` : '',
    `角色：${profile.sourceRole}`,
    profile.summary ? `摘要：${profile.summary}` : '',
    profile.coverage ? `覆盖：${profile.coverage}` : '',
    profile.exclusions ? `排除：${profile.exclusions}` : '',
    profile.tags.length ? `主题：${profile.tags.join('、')}` : '',
    profile.geoMarkets.length ? `市场：${profile.geoMarkets.join('、')}` : '',
    profile.verticals.length ? `垂直：${profile.verticals.join('、')}` : '',
    profile.industries.length ? `行业：${profile.industries.join('、')}` : '',
    profile.languages.length ? `语言：${profile.languages.join('、')}` : '',
    profile.contentTypes.length ? `内容类型：${profile.contentTypes.join('、')}` : '',
    profile.topics.length ? `专题：${profile.topics.join('、')}` : '',
    profile.updateCadence ? `更新频率：${profile.updateCadence}` : '',
    profile.audience ? `受众：${profile.audience}` : '',
    input.social?.bio ? `平台简介：${input.social.bio}` : '',
  ];
  return parts.filter(Boolean).join('\n').slice(0, 6000);
}
