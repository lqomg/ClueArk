import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import {
  SOCIAL_CONTENT_ROLES,
  SOCIAL_ITEM_QUALITIES,
  SOCIAL_POST_TYPES,
  type SocialContentRole,
  type SocialItemQuality,
  type SocialPostType,
} from '../feed-social-classification.util';

export type FeedItemDocument = FeedItem & Document;

@Schema({ _id: false })
export class FeedItemSocialMeta {
  @Prop({ default: '', trim: true, maxlength: 32 })
  platform: string;

  @Prop({ default: '', trim: true, maxlength: 64 })
  postId: string;

  @Prop({ type: String, enum: SOCIAL_POST_TYPES, default: 'unknown' })
  postType: SocialPostType;

  @Prop({ default: '', trim: true, maxlength: 64 })
  authorScreenName: string;

  @Prop({ default: '', trim: true, maxlength: 64 })
  referencedAuthorScreenName: string;

  @Prop({ default: false })
  hasMedia: boolean;

  @Prop({ type: [{ type: String, trim: true, maxlength: 2048 }], default: [] })
  expandedUrls: string[];

  @Prop({ default: '', trim: true, maxlength: 50000 })
  authoredText: string;

  @Prop({ default: '', trim: true, maxlength: 50000 })
  quotedText: string;

  @Prop({ type: [{ url: String, title: String, description: String, providerName: String }], default: [] })
  linkPreviews: Array<{ url: string; title: string; description: string; providerName: string }>;

  @Prop({ type: String, enum: SOCIAL_CONTENT_ROLES, default: 'unknown', index: true })
  contentRole: SocialContentRole;

  @Prop({ type: String, enum: SOCIAL_ITEM_QUALITIES, default: 'normal', index: true })
  quality: SocialItemQuality;

  @Prop({ default: true, index: true })
  semanticEligible: boolean;

  @Prop({ default: true, index: true })
  sourceFeedEligible: boolean;

  @Prop({ default: '', trim: true, maxlength: 200 })
  skipReason: string;
}

export const FeedItemSocialMetaSchema = SchemaFactory.createForClass(FeedItemSocialMeta);

@Schema({ timestamps: true })
export class FeedItem {
  @Prop({ type: Types.ObjectId, ref: 'Source', required: true, index: true })
  sourceId: Types.ObjectId;

  /** 信源内 upsert 稳定键：规范化 link 或 guid 的 sha256 hex（不作跨源合并） */
  @Prop({ required: true, maxlength: 64 })
  itemKey: string;

  @Prop({ required: true, trim: true, maxlength: 2048 })
  link: string;

  @Prop({ required: true, trim: true, maxlength: 500 })
  title: string;

  @Prop({ default: '', trim: true, maxlength: 50000 })
  summary: string;

  /** 有效发布时间（入库必填；无可靠来源时间时用抓取时刻） */
  @Prop({ type: Date, required: true, index: true })
  publishedAt: Date;

  /** instant=有钟点；day=仅日历日（展示勿出假 HH:mm） */
  @Prop({ type: String, enum: ['instant', 'day'], default: 'instant' })
  timePrecision: 'instant' | 'day';

  /** 条目配图：RSS enclosure/media/正文图 或 og:image；空串表示已尝试失败 */
  @Prop({ default: '', trim: true, maxlength: 2048 })
  imageUrl: string;

  /** 证据配图转存 R2 后的 object key；未转存为空 */
  @Prop({ default: '', trim: true, maxlength: 512 })
  imageKey: string;

  @Prop({ default: '', trim: true, maxlength: 512 })
  guid: string;

  @Prop({ type: FeedItemSocialMetaSchema, default: null })
  social: FeedItemSocialMeta | null;

  /** 相似报道聚类：同簇共享最小 _id；未合并为 null */
  @Prop({ type: Types.ObjectId, default: null, index: true })
  clusterId: Types.ObjectId | null;

  /** 标题向量（增量聚类读写；列表接口不返回。完整相似检索走 Qdrant） */
  @Prop({ type: [Number], default: undefined, select: false })
  simEmbedTitle?: number[];

  /**
   * 监控 pipeline：embedded | matched | failed；缺省 null=未嵌入。
   * 字面 `pending` 基本不写入；运营筛选「未嵌入」须含 null / 缺字段。
   */
  @Prop({ type: String, default: null, index: true })
  pipelineStatus?: string | null;

  @Prop({ type: Date, default: null })
  embeddedAt?: Date | null;
}

export const FeedItemSchema = SchemaFactory.createForClass(FeedItem);

FeedItemSchema.index(
  { sourceId: 1, itemKey: 1 },
  { unique: true },
);

FeedItemSchema.index({ publishedAt: -1, createdAt: -1 });
FeedItemSchema.index({ clusterId: 1, sourceId: 1, publishedAt: -1 });
FeedItemSchema.index({ sourceId: 1, 'social.sourceFeedEligible': 1, publishedAt: -1 });
/** 增量聚类候选：按创建时间扫近期已嵌入标题向量的条目 */
FeedItemSchema.index(
  { createdAt: -1 },
  { partialFilterExpression: { 'simEmbedTitle.0': { $exists: true } } },
);
