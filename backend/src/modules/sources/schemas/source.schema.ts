import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, SchemaTypes } from 'mongoose';
import { SOURCE_KINDS, type SourceKind } from '../source-kind';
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
import type { SourceConfig } from '../source-config.types';

export type SourceDocument = Source & Document;

/** Unified crawl runtime (watermarks / errors); static identity lives in config. */
@Schema({ _id: false })
export class SourceCrawlState {
  @Prop({ type: Date, default: null })
  lastSuccessAt: Date | null;

  @Prop({ type: Date, default: null })
  lastErrorAt: Date | null;

  @Prop({ default: '', trim: true, maxlength: 500 })
  lastError: string;

  /** Opaque cursor (e.g. social lastSeenPostId). */
  @Prop({ trim: true, maxlength: 64, default: null })
  cursor: string | null;

  /** Content hash for web change detection. */
  @Prop({ default: '', trim: true, maxlength: 128 })
  contentHash: string;
}
export const SourceCrawlStateSchema = SchemaFactory.createForClass(SourceCrawlState);

/** Unified source profile for retrieval and LLM source selection. */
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

/** Heng/expand pick provenance (audit: which monitor discovered; kept after enable). */
@Schema({ _id: false })
export class SourceExpandOrigin {
  @Prop({ required: true, trim: true, maxlength: 24 })
  monitorId: string;

  /** Expand job provenance: ObjectId or prefixed forms like `heng-suggest:${monitorId}` */
  @Prop({ trim: true, maxlength: 80 })
  expandJobId?: string;

  @Prop({ type: Date, default: () => new Date() })
  requestedAt: Date;
}
export const SourceExpandOriginSchema = SchemaFactory.createForClass(SourceExpandOrigin);

/**
 * Site-wide unified source.
 * Static kind config in `config`; crawl runtime in `crawl`.
 */
@Schema({ timestamps: true })
export class Source {
  @Prop({ type: String, enum: SOURCE_KINDS, required: true, index: true })
  kind: SourceKind;

  @Prop({ required: true, trim: true, maxlength: 200 })
  displayName: string;

  @Prop({ required: true, maxlength: 512 })
  fingerprint: string;

  /** Kind-specific static config; shape validated by the SourceIngestAdapter. */
  @Prop({ type: SchemaTypes.Mixed, required: true })
  config: SourceConfig;

  @Prop({ type: SourceCrawlStateSchema, default: () => ({}) })
  crawl: SourceCrawlState;

  @Prop({ type: SourceProfileSchema, default: () => ({}) })
  sourceProfile: SourceProfile;

  @Prop({ default: '', trim: true, maxlength: 2000 })
  note: string;

  /** R2 object key (e.g. source-avatars/<sha256-32>.png); public URL joined at API serialization. */
  @Prop({ trim: true, maxlength: 200, default: null })
  avatarKey: string | null;

  @Prop({ default: true, index: true })
  enabled: boolean;

  @Prop({ type: SourceExpandOriginSchema, default: null })
  expandOrigin: SourceExpandOrigin | null;

  @Prop({ default: 0 })
  sortOrder: number;

  /** Monitor reference count; ingest embedding ignores this; LLM enrichment scan still uses >0. */
  @Prop({ default: 0, index: true })
  monitoredByCount: number;

  /** Poll interval (seconds); used by scheduler. */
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

SourceSchema.index(
  { fingerprint: 1 },
  { unique: true, partialFilterExpression: { deletedAt: null } },
);

SourceSchema.index({ enabled: 1, sortOrder: 1, displayName: 1 });
SourceSchema.index({ enabled: 1, kind: 1, updatedAt: -1 });
SourceSchema.index({ enabled: 1, kind: 1, 'config.platform': 1 });
SourceSchema.index({ enabled: 1, 'sourceProfile.tags': 1 });
SourceSchema.index({ enabled: 1, 'sourceProfile.industries': 1 });
SourceSchema.index({ enabled: 1, 'sourceProfile.geoMarkets': 1 });
SourceSchema.index({ enabled: 1, 'sourceProfile.verticals': 1 });
SourceSchema.index({ enabled: 1, 'sourceProfile.languages': 1 });
SourceSchema.index({ enabled: 1, 'sourceProfile.sourceRole': 1 });
