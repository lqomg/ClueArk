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

  /** Per-source stable upsert key: sha256 hex of normalized link or guid (no cross-source merge). */
  @Prop({ required: true, maxlength: 64 })
  itemKey: string;

  @Prop({ required: true, trim: true, maxlength: 2048 })
  link: string;

  @Prop({ required: true, trim: true, maxlength: 500 })
  title: string;

  @Prop({ default: '', trim: true, maxlength: 50000 })
  summary: string;

  /** Effective published time (required on ingest; fetch time when no reliable source time). */
  @Prop({ type: Date, required: true, index: true })
  publishedAt: Date;

  /** instant=has clock time; day=calendar day only (do not show fake HH:mm). */
  @Prop({ type: String, enum: ['instant', 'day'], default: 'instant' })
  timePrecision: 'instant' | 'day';

  /** Item image: RSS enclosure/media/body img or og:image; empty string = tried and failed. */
  @Prop({ default: '', trim: true, maxlength: 2048 })
  imageUrl: string;

  /** R2 object key after evidence image rehost; empty if not rehosted. */
  @Prop({ default: '', trim: true, maxlength: 512 })
  imageKey: string;

  @Prop({ default: '', trim: true, maxlength: 512 })
  guid: string;

  @Prop({ type: FeedItemSocialMetaSchema, default: null })
  social: FeedItemSocialMeta | null;

  /** Similar-story cluster: cluster shares min _id; null if not merged. */
  @Prop({ type: Types.ObjectId, default: null, index: true })
  clusterId: Types.ObjectId | null;

  /** Title embedding (incremental cluster R/W; omitted from list APIs; full similarity via Qdrant). */
  @Prop({ type: [Number], default: undefined, select: false })
  simEmbedTitle?: number[];

  /**
   * Monitor pipeline: embedded | matched | failed; default null = not embedded.
   * Literal `pending` is rarely stored; ops filters for "not embedded" must include null / missing field.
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
/** Incremental cluster candidates: recent items with title embeddings by createdAt. */
FeedItemSchema.index(
  { createdAt: -1 },
  { partialFilterExpression: { 'simEmbedTitle.0': { $exists: true } } },
);
