import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SOCIAL_PLATFORMS, type SocialPlatform } from '../social-platform';
import { SOURCE_KINDS, type SourceKind } from '../source-kind';
import { SOURCE_WEB_MODES, type SourceWebMode } from '../source-web';
import {
  SOURCE_PROFILE_CONFIDENCES,
  SOURCE_PROFILE_SOURCE_ROLES,
  type SourceProfileConfidence,
  type SourceProfileSourceRole,
} from '../source-profile';
import {
  SOURCE_PROFILE_AUDIENCES,
  SOURCE_PROFILE_CONTENT_LANGUAGES,
  SOURCE_PROFILE_CONTENT_TYPES,
  SOURCE_PROFILE_GEO_MARKETS,
  SOURCE_PROFILE_INDUSTRIES,
  SOURCE_PROFILE_UPDATE_CADENCES,
  SOURCE_PROFILE_VERTICALS,
} from '../source-profile-taxonomy';

export type SourceDocument = Source & Document;

@Schema({ _id: false })
export class SourceRss {
  @Prop({ required: true, trim: true, maxlength: 2048 })
  feedUrl: string;

  @Prop({ trim: true, maxlength: 2048 })
  siteUrl?: string;

  @Prop({ trim: true, maxlength: 200 })
  titleHint?: string;
}
export const SourceRssSchema = SchemaFactory.createForClass(SourceRss);

/** 普通网页信源：列表页 / sitemap / 单页。 */
@Schema({ _id: false })
export class SourceWeb {
  @Prop({ required: true, trim: true, maxlength: 2048 })
  url: string;

  @Prop({ type: String, enum: SOURCE_WEB_MODES, default: 'list' })
  mode: SourceWebMode;

  @Prop({ default: '', trim: true, maxlength: 300 })
  listItemSelector: string;

  @Prop({ default: '', trim: true, maxlength: 300 })
  linkSelector: string;

  @Prop({ default: '', trim: true, maxlength: 300 })
  titleSelector: string;

  @Prop({ default: '', trim: true, maxlength: 300 })
  summarySelector: string;

  @Prop({ default: '', trim: true, maxlength: 300 })
  publishedAtSelector: string;

  @Prop({ type: [{ type: String, trim: true, maxlength: 200 }], default: [] })
  includePatterns: string[];

  @Prop({ type: [{ type: String, trim: true, maxlength: 200 }], default: [] })
  excludePatterns: string[];

  @Prop({ default: '', trim: true, maxlength: 128 })
  lastContentHash: string;

  @Prop({ type: Date, default: null })
  lastSuccessAt: Date | null;

  @Prop({ type: Date, default: null })
  lastErrorAt: Date | null;

  @Prop({ default: '', trim: true, maxlength: 500 })
  lastError: string;
}
export const SourceWebSchema = SchemaFactory.createForClass(SourceWeb);

/** 给检索与 LLM 选源使用的统一信源画像 */
@Schema({ _id: false })
export class SourceProfile {
  @Prop({ default: '', trim: true, maxlength: 2000 })
  summary: string;

  @Prop({ default: '', trim: true, maxlength: 2000 })
  coverage: string;

  @Prop({ default: '', trim: true, maxlength: 1000 })
  exclusions: string;

  @Prop({ type: [{ type: String, trim: true, maxlength: 64 }], default: [] })
  tags: string[];

  @Prop({ type: [{ type: String, enum: SOURCE_PROFILE_GEO_MARKETS }], default: [] })
  geoMarkets: string[];

  @Prop({ type: [{ type: String, enum: SOURCE_PROFILE_VERTICALS }], default: [] })
  verticals: string[];

  @Prop({ type: [{ type: String, enum: SOURCE_PROFILE_INDUSTRIES }], default: [] })
  industries: string[];

  @Prop({ type: [{ type: String, enum: SOURCE_PROFILE_CONTENT_LANGUAGES }], default: [] })
  languages: string[];

  @Prop({ type: [{ type: String, enum: SOURCE_PROFILE_CONTENT_TYPES }], default: [] })
  contentTypes: string[];

  @Prop({ type: [{ type: String, trim: true, maxlength: 64 }], default: [] })
  topics: string[];

  @Prop({ type: String, enum: SOURCE_PROFILE_UPDATE_CADENCES, default: 'daily' })
  updateCadence: string;

  @Prop({ type: String, enum: SOURCE_PROFILE_AUDIENCES, default: 'professional' })
  audience: string;

  @Prop({ type: String, enum: SOURCE_PROFILE_SOURCE_ROLES, default: 'other' })
  sourceRole: SourceProfileSourceRole;

  @Prop({ type: String, enum: SOURCE_PROFILE_CONFIDENCES, default: 'manual' })
  confidence: SourceProfileConfidence;

  @Prop({ type: Date, default: null })
  updatedAt: Date | null;
}
export const SourceProfileSchema = SchemaFactory.createForClass(SourceProfile);

/** 衡/扩源选出溯源（审计：由哪个专题发现；启用后仍保留） */
@Schema({ _id: false })
export class SourceExpandOrigin {
  @Prop({ required: true, trim: true, maxlength: 24 })
  monitorId: string;

  /** 扩源任务溯源：ObjectId 或 `heng-suggest:${monitorId}` 等前缀形式 */
  @Prop({ trim: true, maxlength: 80 })
  expandJobId?: string;

  @Prop({ type: Date, default: () => new Date() })
  requestedAt: Date;
}
export const SourceExpandOriginSchema = SchemaFactory.createForClass(SourceExpandOrigin);

/** 社交账号信源（X 等） */
@Schema({ _id: false })
export class SourceSocial {
  @Prop({ type: String, enum: SOCIAL_PLATFORMS, required: true })
  platform: SocialPlatform;

  /** 平台用户 ID（X snowflake） */
  @Prop({ required: true, trim: true, maxlength: 32 })
  userId: string;

  @Prop({ required: true, trim: true, maxlength: 64 })
  screenName: string;

  @Prop({ trim: true, maxlength: 2048 })
  profileUrl?: string;

  /** 平台公开简介，原始资料；AI 选源说明放在 sourceProfile */
  @Prop({ default: '', trim: true, maxlength: 2000 })
  bio: string;

  /** 增量水位：已入库的最新帖子 ID */
  @Prop({ trim: true, maxlength: 32, default: null })
  lastSeenPostId: string | null;

  @Prop({ type: Date, default: null })
  lastSuccessAt: Date | null;

  @Prop({ type: Date, default: null })
  lastErrorAt: Date | null;

  @Prop({ default: '', trim: true, maxlength: 500 })
  lastError: string;
}
export const SourceSocialSchema = SchemaFactory.createForClass(SourceSocial);

/**
 * 全站统一信源。
 * 信源池由系统内置种子与管理员后台维护的信源共同组成，不做来源归属区分。
 */
@Schema({ timestamps: true })
export class Source {
  @Prop({ type: String, enum: SOURCE_KINDS, required: true, index: true })
  kind: SourceKind;

  @Prop({ required: true, trim: true, maxlength: 200 })
  displayName: string;

  @Prop({ required: true, maxlength: 512 })
  fingerprint: string;

  @Prop({ type: SourceRssSchema })
  rss?: SourceRss;

  @Prop({ type: SourceSocialSchema })
  social?: SourceSocial;

  @Prop({ type: SourceWebSchema })
  web?: SourceWeb;

  @Prop({ type: SourceProfileSchema, default: () => ({}) })
  sourceProfile: SourceProfile;

  @Prop({ default: '', trim: true, maxlength: 2000 })
  note: string;

  /** R2 对象 key（如 source-avatars/<sha256-32>.png）；公开 URL 由 API 序列化时拼接 */
  @Prop({ trim: true, maxlength: 200, default: null })
  avatarKey: string | null;

  @Prop({ default: true, index: true })
  enabled: boolean;

  @Prop({ type: SourceExpandOriginSchema, default: null })
  expandOrigin: SourceExpandOrigin | null;

  @Prop({ default: 0 })
  sortOrder: number;

  /** 被多少监控引用（引用计数）；ingest 向量化不依赖此字段，LLM 富化扫库仍用 >0 */
  @Prop({ default: 0, index: true })
  monitoredByCount: number;

  /** 轮询间隔（秒）；RSS 调度器使用 */
  @Prop({ default: null })
  pollIntervalSec: number | null;

  @Prop({ type: Date, default: null })
  lastPolledAt: Date | null;

  @Prop({ type: Date, default: null, index: true })
  nextPollAt: Date | null;

  @Prop({ type: Date, default: null })
  deletedAt: Date | null;
}

export const SourceSchema = SchemaFactory.createForClass(Source);

// partial 仅用 deletedAt:null（勿用 $exists:false：$or 形态在部分 Mongo 版本建索引会失败）
SourceSchema.index(
  { fingerprint: 1 },
  { unique: true, partialFilterExpression: { deletedAt: null } },
);

SourceSchema.index({ enabled: 1, sortOrder: 1, displayName: 1 });
SourceSchema.index({ enabled: 1, kind: 1, updatedAt: -1 });
SourceSchema.index({ enabled: 1, 'sourceProfile.tags': 1 });
SourceSchema.index({ enabled: 1, 'sourceProfile.industries': 1 });
SourceSchema.index({ enabled: 1, 'sourceProfile.geoMarkets': 1 });
SourceSchema.index({ enabled: 1, 'sourceProfile.verticals': 1 });
SourceSchema.index({ enabled: 1, 'sourceProfile.languages': 1 });
SourceSchema.index({ enabled: 1, 'sourceProfile.sourceRole': 1 });