import { SOURCE_KIND, SOURCE_KINDS, type SourceKind } from './source-kind';
import { parseSocialPlatform, socialProfileUrl, type SocialPlatform } from './social-platform';
import { buildFingerprint } from './fingerprint.util';
import { isValidSourceAvatarKey } from './source-avatar.util';
import type { CreateSourceDto } from './dto/create-source.dto';
import type { UpdateSourceDto } from './dto/update-source.dto';
import { SOURCE_WEB_MODES, type SourceWebMode } from './source-web';
import {
  SOURCE_PROFILE_CONFIDENCES,
  SOURCE_PROFILE_SOURCE_ROLES,
  type SourceProfileConfidence,
  type SourceProfileSourceRole,
} from './source-profile';
import {
  SOURCE_PROFILE_AUDIENCES,
  SOURCE_PROFILE_CONTENT_LANGUAGES,
  SOURCE_PROFILE_CONTENT_TYPES,
  SOURCE_PROFILE_GEO_MARKETS,
  SOURCE_PROFILE_INDUSTRIES,
  SOURCE_PROFILE_UPDATE_CADENCES,
  SOURCE_PROFILE_VERTICALS,
} from './source-profile-taxonomy';

export const SOURCES_JSON_FORMAT = 'clueark-sources' as const;
export const SOURCES_JSON_VERSION = 3 as const;
export const SOURCES_JSON_IMPORT_MAX = 2000 as const;

export type SocialImportShape = {
  platform: SocialPlatform;
  userId: string;
  screenName: string;
  profileUrl: string;
  bio?: string;
};

export type WebImportShape = {
  url: string;
  mode: SourceWebMode;
  listItemSelector?: string;
  linkSelector?: string;
  titleSelector?: string;
  summarySelector?: string;
  publishedAtSelector?: string;
  includePatterns?: string[];
  excludePatterns?: string[];
};

export type AdminCreateWithFlags = CreateSourceDto & {
  enabled?: boolean;
  sortOrder?: number;
  pollIntervalSec?: number | null;
  /** JSON import create: social must include full userId; resolve forbidden. */
  importViaJson?: boolean;
};

export type SourceImportExportRow = {
  id?: string;
  /** Cross-env match key: import prefers fingerprint overlay (preserve _id). */
  fingerprint?: string;
  kind: SourceKind;
  displayName: string;
  note?: string;
  enabled?: boolean;
  sortOrder?: number;
  /** R2 object key in shared bucket; usable across environments. */
  avatarKey?: string | null;
  pollIntervalSec?: number | null;
  rss?: Record<string, unknown>;
  social?: SocialImportShape;
  web?: WebImportShape;
  sourceProfile?: SourceProfileShape;
};

export function normalizeImportSourcesArray(body: unknown): unknown[] {
  if (Array.isArray(body)) {
    if (body.length > SOURCES_JSON_IMPORT_MAX) throw new Error('too_many_sources');
    return body;
  }
  if (body && typeof body === 'object') {
    const src = (body as { sources?: unknown }).sources;
    if (Array.isArray(src)) {
      if (src.length > SOURCES_JSON_IMPORT_MAX) throw new Error('too_many_sources');
      return src;
    }
  }
  throw new Error('invalid_shape');
}

export function isObjectId24(s: string): boolean {
  return /^[a-f0-9]{24}$/i.test(s);
}

/**
 * Fingerprint candidates from an import row (cross-env overlay):
 * 1. Explicit fingerprint on row (from export; most reliable);
 * 2. Recomputed from row fields (hand-written/legacy JSON; raw vs normalized URL may differ; fallback only).
 * Tolerant: missing/invalid fields yield fewer candidates, no throw.
 */
export function importRowFingerprintCandidates(r: Record<string, unknown>): string[] {
  const out = new Set<string>();

  if (typeof r.fingerprint === 'string') {
    const fp = r.fingerprint.trim();
    if (fp && fp.length <= 512) out.add(fp);
  }

  const kind = parseKind(r.kind);
  if (kind === SOURCE_KIND.RSS && r.rss && typeof r.rss === 'object' && !Array.isArray(r.rss)) {
    const feedUrl = (r.rss as Record<string, unknown>).feedUrl;
    if (typeof feedUrl === 'string') {
      const fp = buildFingerprint(SOURCE_KIND.RSS, { rssFeedUrl: feedUrl });
      if (fp) out.add(fp);
    }
  } else if (kind === SOURCE_KIND.SOCIAL && r.social && typeof r.social === 'object' && !Array.isArray(r.social)) {
    const s = r.social as Record<string, unknown>;
    const platform = parseSocialPlatform(typeof s.platform === 'string' ? s.platform : '');
    const userId = typeof s.userId === 'string' ? s.userId.trim() : '';
    if (platform && userId) {
      const fp = buildFingerprint(SOURCE_KIND.SOCIAL, { socialPlatform: platform, socialUserId: userId });
      if (fp) out.add(fp);
    }
  } else if (kind === SOURCE_KIND.WEB && r.web && typeof r.web === 'object' && !Array.isArray(r.web)) {
    const url = (r.web as Record<string, unknown>).url;
    if (typeof url === 'string') {
      const fp = buildFingerprint(SOURCE_KIND.WEB, { webUrl: url });
      if (fp) out.add(fp);
    }
  }

  return [...out];
}

function parseKind(v: unknown): SourceKind | null {
  if (typeof v !== 'string') return null;
  const k = v.trim() as SourceKind;
  return (SOURCE_KINDS as readonly string[]).includes(k) ? (k as SourceKind) : null;
}

type SourceProfileShape = {
  summary?: string;
  coverage?: string;
  exclusions?: string;
  tags?: string[];
  geoMarkets?: string[];
  verticals?: string[];
  industries?: string[];
  languages?: string[];
  contentTypes?: string[];
  topics?: string[];
  updateCadence?: string;
  audience?: string;
  sourceRole?: SourceProfileSourceRole;
  confidence?: SourceProfileConfidence;
};

const SOURCE_PROFILE_ROLES_SET = new Set<string>([...SOURCE_PROFILE_SOURCE_ROLES]);
const SOURCE_PROFILE_CONFIDENCES_SET = new Set<string>([...SOURCE_PROFILE_CONFIDENCES]);
const GEO_SET = new Set<string>([...SOURCE_PROFILE_GEO_MARKETS]);
const VERTICAL_SET = new Set<string>([...SOURCE_PROFILE_VERTICALS]);
const INDUSTRY_SET = new Set<string>([...SOURCE_PROFILE_INDUSTRIES]);
const LANGUAGE_SET = new Set<string>([...SOURCE_PROFILE_CONTENT_LANGUAGES]);
const CONTENT_TYPE_SET = new Set<string>([...SOURCE_PROFILE_CONTENT_TYPES]);
const CADENCE_SET = new Set<string>([...SOURCE_PROFILE_UPDATE_CADENCES]);
const AUDIENCE_SET = new Set<string>([...SOURCE_PROFILE_AUDIENCES]);

function parseStringList(raw: unknown, key: string): string[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) throw new Error(`invalid_${key}`);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') throw new Error(`invalid_${key}`);
    const t = item.trim();
    if (!t) continue;
    if (t.length > 64) throw new Error(`invalid_${key}`);
    const k = t.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(t);
    if (out.length > 24) throw new Error(`invalid_${key}`);
  }
  return out;
}

function parseControlledList(raw: unknown, key: string, allowed: Set<string>, max: number): string[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) throw new Error(`invalid_${key}`);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') throw new Error(`invalid_${key}`);
    const t = item.trim();
    if (!t || !allowed.has(t)) throw new Error(`invalid_${key}`);
    if (seen.has(t)) continue;
    seen.add(t);
    out.push(t);
    if (out.length > max) throw new Error(`invalid_${key}`);
  }
  return out;
}

function parseSourceProfile(raw: unknown): SourceProfileShape | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new Error('invalid_source_profile');
  const r = raw as Record<string, unknown>;
  const out: SourceProfileShape = {};
  for (const key of ['summary', 'coverage', 'exclusions'] as const) {
    if (r[key] === undefined) continue;
    if (typeof r[key] !== 'string') throw new Error('invalid_source_profile');
    const limit = key === 'exclusions' ? 1000 : 2000;
    const t = r[key].trim();
    if (t.length > limit) throw new Error('invalid_source_profile');
    out[key] = t;
  }
  const tags = parseStringList(r.tags, 'source_profile_tags');
  if (tags !== undefined) out.tags = tags;
  const geoMarkets = parseControlledList(r.geoMarkets, 'source_profile_geo_markets', GEO_SET, 8);
  if (geoMarkets !== undefined) out.geoMarkets = geoMarkets;
  const verticals = parseControlledList(r.verticals, 'source_profile_verticals', VERTICAL_SET, 8);
  if (verticals !== undefined) out.verticals = verticals;
  const industries = parseControlledList(r.industries, 'source_profile_industries', INDUSTRY_SET, 12);
  if (industries !== undefined) out.industries = industries;
  const languages = parseControlledList(r.languages, 'source_profile_languages', LANGUAGE_SET, 8);
  if (languages !== undefined) out.languages = languages;
  const contentTypes = parseControlledList(r.contentTypes, 'source_profile_content_types', CONTENT_TYPE_SET, 8);
  if (contentTypes !== undefined) out.contentTypes = contentTypes;
  const topics = parseStringList(r.topics, 'source_profile_topics');
  if (topics !== undefined) out.topics = topics;
  if (r.updateCadence !== undefined) {
    if (typeof r.updateCadence !== 'string' || !CADENCE_SET.has(r.updateCadence)) {
      throw new Error('invalid_source_profile');
    }
    out.updateCadence = r.updateCadence;
  }
  if (r.audience !== undefined) {
    if (typeof r.audience !== 'string' || !AUDIENCE_SET.has(r.audience)) {
      throw new Error('invalid_source_profile');
    }
    out.audience = r.audience;
  }
  if (r.sourceRole !== undefined) {
    if (typeof r.sourceRole !== 'string' || !SOURCE_PROFILE_ROLES_SET.has(r.sourceRole)) {
      throw new Error('invalid_source_profile');
    }
    out.sourceRole = r.sourceRole as SourceProfileSourceRole;
  }
  if (r.confidence !== undefined) {
    if (typeof r.confidence !== 'string' || !SOURCE_PROFILE_CONFIDENCES_SET.has(r.confidence)) {
      throw new Error('invalid_source_profile');
    }
    out.confidence = r.confidence as SourceProfileConfidence;
  }
  return out;
}

/** Parse social import fields (must be ingest-complete: platform + numeric userId + screenName). */
export function parseSocialImportFields(raw: unknown): SocialImportShape {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('social_required');
  const o = raw as Record<string, unknown>;

  const platformRaw = typeof o.platform === 'string' ? o.platform.trim() : '';
  const platform = parseSocialPlatform(platformRaw);
  if (!platform) throw new Error('invalid_social_platform');

  const userId = typeof o.userId === 'string' ? o.userId.trim() : '';
  if (!userId || !/^\d+$/.test(userId)) throw new Error('social_user_id_required');
  if (userId.length > 32) throw new Error('invalid_social_user_id');

  const screenName = typeof o.screenName === 'string' ? o.screenName.replace(/^@/, '').trim() : '';
  if (!screenName || screenName.length > 64) throw new Error('social_screen_name_required');

  let profileUrl = typeof o.profileUrl === 'string' ? o.profileUrl.trim() : '';
  if (!profileUrl) profileUrl = socialProfileUrl(platform, screenName);
  if (!profileUrl || profileUrl.length > 2048) throw new Error('invalid_social_profile_url');

  const bioRaw = typeof o.bio === 'string' ? o.bio.trim() : '';
  if (bioRaw.length > 2000) throw new Error('invalid_social_bio');

  return {
    platform,
    userId,
    screenName,
    profileUrl,
    ...(bioRaw ? { bio: bioRaw } : {}),
  };
}

/** Update import: social.userId/platform must match DB (cannot change primary key via import). */
export function assertSocialImportMatchesExisting(
  imported: SocialImportShape,
  existing: { platform?: string; userId?: string },
): void {
  const curPlatform = typeof existing.platform === 'string' ? existing.platform.trim() : '';
  const curUserId = typeof existing.userId === 'string' ? existing.userId.trim() : '';
  if (curPlatform && imported.platform !== curPlatform) throw new Error('social_platform_immutable');
  if (curUserId && imported.userId !== curUserId) throw new Error('social_user_id_immutable');
}

function parsePatternList(raw: unknown, key: string): string[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) throw new Error(`invalid_${key}`);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') throw new Error(`invalid_${key}`);
    const t = item.trim();
    if (!t) continue;
    if (t.length > 200) throw new Error(`invalid_${key}`);
    const k = t.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(t);
    if (out.length > 20) throw new Error(`invalid_${key}`);
  }
  return out;
}

function copyOptionalSelector(raw: unknown, key: string, out: Record<string, unknown>): void {
  if (raw === undefined) return;
  if (typeof raw !== 'string') throw new Error(`invalid_web_${key}`);
  const t = raw.trim();
  if (t.length > 300) throw new Error(`invalid_web_${key}`);
  if (t) out[key] = t;
}

export function parseWebImportFields(raw: unknown): WebImportShape {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('web_required');
  const o = raw as Record<string, unknown>;
  const url = typeof o.url === 'string' ? o.url.trim() : '';
  if (!url || url.length > 2048) throw new Error('web_url_required');
  const modeRaw = typeof o.mode === 'string' ? o.mode.trim() : 'list';
  if (!(SOURCE_WEB_MODES as readonly string[]).includes(modeRaw)) throw new Error('invalid_web_mode');

  const out: Record<string, unknown> = {
    url,
    mode: modeRaw as SourceWebMode,
  };
  for (const key of [
    'listItemSelector',
    'linkSelector',
    'titleSelector',
    'summarySelector',
    'publishedAtSelector',
  ] as const) {
    copyOptionalSelector(o[key], key, out);
  }
  const includePatterns = parsePatternList(o.includePatterns, 'web_include_patterns');
  if (includePatterns !== undefined) out.includePatterns = includePatterns;
  const excludePatterns = parsePatternList(o.excludePatterns, 'web_exclude_patterns');
  if (excludePatterns !== undefined) out.excludePatterns = excludePatterns;
  return out as WebImportShape;
}

/** Turn admin list serialization into re-importable rows (strip runtime/read-only fields). */
export function sourceRowToImportExport(row: Record<string, unknown>): SourceImportExportRow {
  const kind = parseKind(row.kind);
  if (!kind) throw new Error('invalid_kind');

  const out: SourceImportExportRow = {
    kind,
    displayName: String(row.displayName ?? '').trim(),
    note: typeof row.note === 'string' ? row.note : '',
    enabled: row.enabled !== false,
  };

  const id = typeof row.id === 'string' ? row.id.trim() : '';
  if (id) out.id = id;

  if (typeof row.sortOrder === 'number' && Number.isFinite(row.sortOrder)) {
    out.sortOrder = Math.trunc(row.sortOrder);
  }

  if (typeof row.avatarKey === 'string' && row.avatarKey.trim()) {
    out.avatarKey = row.avatarKey.trim();
  }

  if (row.pollIntervalSec !== undefined) {
    out.pollIntervalSec =
      typeof row.pollIntervalSec === 'number' && Number.isFinite(row.pollIntervalSec)
        ? row.pollIntervalSec
        : null;
  }

  if (row.sourceProfile && typeof row.sourceProfile === 'object' && !Array.isArray(row.sourceProfile)) {
    const sp = { ...(row.sourceProfile as Record<string, unknown>) };
    delete sp.updatedAt;
    out.sourceProfile = sp as SourceProfileShape;
  }

  if (kind === SOURCE_KIND.RSS && row.rss && typeof row.rss === 'object' && !Array.isArray(row.rss)) {
    const s = row.rss as Record<string, unknown>;
    out.rss = {
      feedUrl: typeof s.feedUrl === 'string' ? s.feedUrl : '',
      ...(typeof s.siteUrl === 'string' && s.siteUrl.trim() ? { siteUrl: s.siteUrl } : {}),
      ...(typeof s.titleHint === 'string' && s.titleHint.trim() ? { titleHint: s.titleHint } : {}),
    };
  } else if (kind === SOURCE_KIND.SOCIAL && row.social && typeof row.social === 'object' && !Array.isArray(row.social)) {
    const s = row.social as Record<string, unknown>;
    const platform = parseSocialPlatform(typeof s.platform === 'string' ? s.platform : '');
    const userId = typeof s.userId === 'string' ? s.userId.trim() : '';
    const screenName = typeof s.screenName === 'string' ? s.screenName.replace(/^@/, '').trim() : '';
    let profileUrl = typeof s.profileUrl === 'string' ? s.profileUrl.trim() : '';
    if (platform && screenName && !profileUrl) profileUrl = socialProfileUrl(platform, screenName);
    const bio = typeof s.bio === 'string' ? s.bio.trim() : '';
    if (platform && userId && screenName && profileUrl) {
      out.social = {
        platform,
        userId,
        screenName,
        profileUrl,
        ...(bio ? { bio } : {}),
      };
    }
  } else if (kind === SOURCE_KIND.WEB && row.web && typeof row.web === 'object' && !Array.isArray(row.web)) {
    const s = row.web as Record<string, unknown>;
    const url = typeof s.url === 'string' ? s.url.trim() : '';
    const modeRaw = typeof s.mode === 'string' ? s.mode.trim() : 'list';
    const mode = (SOURCE_WEB_MODES as readonly string[]).includes(modeRaw) ? (modeRaw as SourceWebMode) : 'list';
    if (url) {
      const web: WebImportShape = { url, mode };
      for (const key of [
        'listItemSelector',
        'linkSelector',
        'titleSelector',
        'summarySelector',
        'publishedAtSelector',
      ] as const) {
        const v = typeof s[key] === 'string' ? s[key].trim() : '';
        if (v) web[key] = v;
      }
      if (Array.isArray(s.includePatterns)) {
        web.includePatterns = s.includePatterns
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .map((x) => x.trim());
      }
      if (Array.isArray(s.excludePatterns)) {
        web.excludePatterns = s.excludePatterns
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .map((x) => x.trim());
      }
      out.web = web;
    }
  }

  return out;
}

/** Parse import row into admin create-source payload (matches AdminCreateSourceDto). */
export function importRowToCreateDto(r: Record<string, unknown>): AdminCreateWithFlags {
  const kind = parseKind(r.kind);
  if (!kind) throw new Error('invalid_kind');

  const displayName = typeof r.displayName === 'string' ? r.displayName.trim() : '';
  if (!displayName || displayName.length > 200) throw new Error('invalid_display_name');

  const noteRaw = r.note;
  const note = typeof noteRaw === 'string' ? noteRaw.trim() : '';
  if (note.length > 2000) throw new Error('invalid_note');
  const sourceProfile = parseSourceProfile(r.sourceProfile);

  const enabled = typeof r.enabled === 'boolean' ? r.enabled : undefined;
  const sortOrder =
    typeof r.sortOrder === 'number' && Number.isFinite(r.sortOrder) ? Math.trunc(r.sortOrder) : undefined;
  let pollIntervalSec: number | null | undefined;
  if (r.pollIntervalSec === null) pollIntervalSec = null;
  else if (typeof r.pollIntervalSec === 'number' && Number.isFinite(r.pollIntervalSec)) {
    pollIntervalSec = Math.trunc(r.pollIntervalSec);
  }

  let avatarKey: string | undefined;
  if (r.avatarKey === null || r.avatarKey === undefined || r.avatarKey === '') avatarKey = undefined;
  else if (typeof r.avatarKey === 'string') {
    const t = r.avatarKey.trim();
    if (t && !isValidSourceAvatarKey(t)) throw new Error('invalid_avatar_key');
    avatarKey = t || undefined;
  } else throw new Error('invalid_avatar_key');

  if (kind === SOURCE_KIND.RSS) {
    const rss = r.rss;
    if (!rss || typeof rss !== 'object' || Array.isArray(rss)) throw new Error('rss_required');
    const s = rss as Record<string, unknown>;
    const feedUrl = typeof s.feedUrl === 'string' ? s.feedUrl.trim() : '';
    if (!feedUrl) throw new Error('rss_feed_required');
    const siteUrl = typeof s.siteUrl === 'string' && s.siteUrl.trim() ? s.siteUrl.trim() : undefined;
    const titleHint = typeof s.titleHint === 'string' && s.titleHint.trim() ? s.titleHint.trim() : undefined;
    if (titleHint && titleHint.length > 200) throw new Error('invalid_title_hint');
    return {
      kind,
      displayName,
      note,
      sourceProfile,
      enabled,
      sortOrder,
      pollIntervalSec,
      avatarKey,
      rss: {
        feedUrl,
        ...(siteUrl ? { siteUrl } : {}),
        ...(titleHint ? { titleHint } : {}),
      },
    };
  }

  if (kind === SOURCE_KIND.SOCIAL) {
    const social = parseSocialImportFields(r.social);
    return {
      kind,
      displayName,
      note,
      sourceProfile,
      enabled,
      sortOrder,
      pollIntervalSec,
      avatarKey,
      social,
      importViaJson: true,
    };
  }

  if (kind === SOURCE_KIND.WEB) {
    return {
      kind,
      displayName,
      note,
      sourceProfile,
      enabled,
      sortOrder,
      pollIntervalSec,
      avatarKey,
      web: parseWebImportFields(r.web),
    };
  }

  throw new Error('invalid_kind');
}

/** Parse import row into update payload (validate against existing kind in DB). */
export function importRowToUpdateDto(expectedKind: SourceKind, r: Record<string, unknown>): UpdateSourceDto {
  const kind = parseKind(r.kind);
  if (!kind || kind !== expectedKind) throw new Error('kind_mismatch');

  const out: UpdateSourceDto = {};

  if (typeof r.displayName === 'string') {
    const t = r.displayName.trim();
    if (!t || t.length > 200) throw new Error('invalid_display_name');
    out.displayName = t;
  }

  if (r.note !== undefined) {
    if (typeof r.note !== 'string') throw new Error('invalid_note');
    if (r.note.length > 2000) throw new Error('invalid_note');
    out.note = r.note.trim();
  }

  if (r.sourceProfile !== undefined) {
    out.sourceProfile = parseSourceProfile(r.sourceProfile);
  }

  if (typeof r.enabled === 'boolean') out.enabled = r.enabled;

  if (r.pollIntervalSec === null) out.pollIntervalSec = null;
  else if (typeof r.pollIntervalSec === 'number' && Number.isFinite(r.pollIntervalSec)) {
    out.pollIntervalSec = Math.trunc(r.pollIntervalSec);
  }

  if (r.sortOrder !== undefined) {
    if (typeof r.sortOrder !== 'number' || !Number.isFinite(r.sortOrder)) throw new Error('invalid_sort_order');
    out.sortOrder = Math.trunc(r.sortOrder);
  }

  if (r.avatarKey !== undefined) {
    if (r.avatarKey === null) out.avatarKey = null;
    else if (typeof r.avatarKey === 'string') {
      const t = r.avatarKey.trim();
      if (t && !isValidSourceAvatarKey(t)) throw new Error('invalid_avatar_key');
      out.avatarKey = t || null;
    } else throw new Error('invalid_avatar_key');
  }

  if (kind === SOURCE_KIND.RSS) {
    const rss = r.rss;
    if (!rss || typeof rss !== 'object' || Array.isArray(rss)) throw new Error('rss_required');
    const s = rss as Record<string, unknown>;
    const feedUrl = typeof s.feedUrl === 'string' ? s.feedUrl.trim() : '';
    if (!feedUrl) throw new Error('rss_feed_required');
    const siteUrl = typeof s.siteUrl === 'string' && s.siteUrl.trim() ? s.siteUrl.trim() : undefined;
    const titleHint = typeof s.titleHint === 'string' && s.titleHint.trim() ? s.titleHint.trim() : undefined;
    if (titleHint && titleHint.length > 200) throw new Error('invalid_title_hint');
    out.rss = {
      feedUrl,
      ...(siteUrl !== undefined ? { siteUrl } : {}),
      ...(titleHint !== undefined ? { titleHint } : {}),
    };
  } else if (kind === SOURCE_KIND.SOCIAL) {
    const social = parseSocialImportFields(r.social);
    out.social = {
      screenName: social.screenName,
      profileUrl: social.profileUrl,
      ...(social.bio !== undefined ? { bio: social.bio } : {}),
    };
  } else if (kind === SOURCE_KIND.WEB) {
    out.web = parseWebImportFields(r.web);
  } else {
    throw new Error('invalid_kind');
  }

  return out;
}
