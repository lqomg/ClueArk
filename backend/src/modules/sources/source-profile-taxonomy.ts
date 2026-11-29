import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

export type GeoMarket =
  | 'cn'
  | 'hk-mo'
  | 'tw'
  | 'us'
  | 'global'
  | 'jp'
  | 'kr'
  | 'eu'
  | 'uk'
  | 'sea'
  | 'in'
  | 'au-nz'
  | 'me'
  | 'latam';

export type IndustrySlug =
  | 'technology'
  | 'internet'
  | 'ai'
  | 'semiconductors'
  | 'software'
  | 'cybersecurity'
  | 'telecom'
  | 'finance'
  | 'banking'
  | 'insurance'
  | 'macro-economy'
  | 'healthcare'
  | 'pharma'
  | 'energy'
  | 'automotive'
  | 'consumer'
  | 'retail'
  | 'media'
  | 'policy'
  | 'legal'
  | 'defense'
  | 'industrials'
  | 'logistics'
  | 'real-estate'
  | 'education'
  | 'climate-esg';

export type ContentLanguage = 'zh-CN' | 'zh-TW' | 'en' | 'ja' | 'ko' | 'de' | 'fr' | 'es' | 'pt' | 'ar';

export type ContentTypeSlug =
  | 'news'
  | 'analysis'
  | 'opinion'
  | 'official-update'
  | 'research'
  | 'data-release'
  | 'product-release'
  | 'regulatory'
  | 'market-data'
  | 'personal-opinion';

export type UpdateCadence = 'breaking' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'irregular';

export type AudienceSlug = 'professional' | 'general' | 'academic' | 'retail-investor' | 'policy-maker';

type TaxonomyFile = {
  geoMarkets: string[];
  verticals: string[];
  industries: string[];
  contentLanguages: string[];
  contentTypes: string[];
  updateCadences: string[];
  audiences: string[];
};

function taxonomyPath(): string {
  const fromEnv = process.env.SOURCE_PROFILE_TAXONOMY_PATH?.trim();
  if (fromEnv) return fromEnv;
  return join(__dirname, '..', '..', '..', '..', 'data', 'source-profile-taxonomy.json');
}

function loadTaxonomyFile(): TaxonomyFile {
  const path = taxonomyPath();
  if (!existsSync(path)) {
    throw new Error(`[ClueArk] 未找到信源画像词表: ${path}`);
  }
  return JSON.parse(readFileSync(path, 'utf8')) as TaxonomyFile;
}

const TAXONOMY = loadTaxonomyFile();

export const SOURCE_PROFILE_GEO_MARKETS = Object.freeze([...TAXONOMY.geoMarkets]) as readonly GeoMarket[];
export const SOURCE_PROFILE_VERTICALS = Object.freeze([...TAXONOMY.verticals]) as readonly string[];
export const SOURCE_PROFILE_INDUSTRIES = Object.freeze([...TAXONOMY.industries]) as readonly IndustrySlug[];
export const SOURCE_PROFILE_CONTENT_LANGUAGES = Object.freeze(
  [...TAXONOMY.contentLanguages],
) as readonly ContentLanguage[];
export const SOURCE_PROFILE_CONTENT_TYPES = Object.freeze([...TAXONOMY.contentTypes]) as readonly ContentTypeSlug[];
export const SOURCE_PROFILE_UPDATE_CADENCES = Object.freeze(
  [...TAXONOMY.updateCadences],
) as readonly UpdateCadence[];
export const SOURCE_PROFILE_AUDIENCES = Object.freeze([...TAXONOMY.audiences]) as readonly AudienceSlug[];

const GEO_SET = new Set<string>(SOURCE_PROFILE_GEO_MARKETS);
const VERTICAL_SET = new Set<string>(SOURCE_PROFILE_VERTICALS);
const INDUSTRY_SET = new Set<string>(SOURCE_PROFILE_INDUSTRIES);
const LANGUAGE_SET = new Set<string>(SOURCE_PROFILE_CONTENT_LANGUAGES);
const CONTENT_TYPE_SET = new Set<string>(SOURCE_PROFILE_CONTENT_TYPES);
const CADENCE_SET = new Set<string>(SOURCE_PROFILE_UPDATE_CADENCES);
const AUDIENCE_SET = new Set<string>(SOURCE_PROFILE_AUDIENCES);

export function isGeoMarket(value: string): value is GeoMarket {
  return GEO_SET.has(value);
}

export function isVerticalSlug(value: string): boolean {
  return VERTICAL_SET.has(value);
}

export function isIndustrySlug(value: string): value is IndustrySlug {
  return INDUSTRY_SET.has(value);
}

export function isContentLanguage(value: string): value is ContentLanguage {
  return LANGUAGE_SET.has(value);
}

export function isContentTypeSlug(value: string): value is ContentTypeSlug {
  return CONTENT_TYPE_SET.has(value);
}

export function isUpdateCadence(value: string): value is UpdateCadence {
  return CADENCE_SET.has(value);
}

export function isAudienceSlug(value: string): value is AudienceSlug {
  return AUDIENCE_SET.has(value);
}

export function filterGeoMarkets(values: unknown, max = 8): GeoMarket[] {
  return filterSlugs(values, GEO_SET, max) as GeoMarket[];
}

export function filterVerticals(values: unknown, max = 8): string[] {
  return filterSlugs(values, VERTICAL_SET, max);
}

export function filterIndustries(values: unknown, max = 12): IndustrySlug[] {
  return filterSlugs(values, INDUSTRY_SET, max) as IndustrySlug[];
}

export function filterContentLanguages(values: unknown, max = 8): ContentLanguage[] {
  return filterSlugs(values, LANGUAGE_SET, max) as ContentLanguage[];
}

export function filterContentTypes(values: unknown, max = 8): ContentTypeSlug[] {
  return filterSlugs(values, CONTENT_TYPE_SET, max) as ContentTypeSlug[];
}

export function filterTopics(values: unknown, max = 16): string[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of values) {
    if (typeof item !== 'string') continue;
    const t = item.trim().slice(0, 64);
    if (!t) continue;
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
    if (out.length >= max) break;
  }
  return out;
}

function filterSlugs(values: unknown, allowed: Set<string>, max: number): string[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of values) {
    if (typeof item !== 'string') continue;
    const t = item.trim();
    if (!t || !allowed.has(t)) continue;
    if (seen.has(t)) continue;
    seen.add(t);
    out.push(t);
    if (out.length >= max) break;
  }
  return out;
}

export function taxonomyPromptLines(): string {
  return [
    `geoMarkets: ${SOURCE_PROFILE_GEO_MARKETS.join('|')}`,
    `verticals: 从 vertical slug 列表选取 1～3 项（如 semiconductors、ai-ml）`,
    `industries: ${SOURCE_PROFILE_INDUSTRIES.join('|')}`,
    `languages: ${SOURCE_PROFILE_CONTENT_LANGUAGES.join('|')}`,
    `contentTypes: ${SOURCE_PROFILE_CONTENT_TYPES.join('|')}`,
    `updateCadence: ${SOURCE_PROFILE_UPDATE_CADENCES.join('|')}`,
    `audience: ${SOURCE_PROFILE_AUDIENCES.join('|')}`,
  ].join('\n');
}
