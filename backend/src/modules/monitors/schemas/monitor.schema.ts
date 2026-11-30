import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import {
  MONITOR_SOURCE_ROLES,
  MONITOR_FEED_STRICTNESS_VALUES,
  type MonitorSourceRole,
  type MonitorFeedStrictness,
} from '../monitor-source-role';
import {
  MONITOR_SOURCE_COVERAGE_STATUSES,
  type MonitorSourceCoverageStatus,
} from '../monitor-source-coverage.util';
import type { MonitorJudgeSettings } from '../monitor-judge.types';
import {
  normalizePublicMonitorCategory,
  PUBLIC_MONITOR_CATEGORIES,
  type PublicMonitorCategory,
} from '../public-monitor-category';
import { DEFAULT_MONITOR_JUDGE } from '../monitor-judge.util';
import { SEMANTIC_FACET_KINDS, type SemanticFacetKind } from '../monitor-semantic.util';
import {
  MONITOR_TRACK_MODES,
  MONITOR_NOTIFY_POLICIES,
  type MonitorTrackMode,
  type MonitorNotifyPolicy,
} from '../monitor-track.types';
export type MonitorDocument = Monitor & Document;

export const MONITOR_PRODUCT_STATUSES = [
  'clarifying',
  'researching',
  'first_issue_ready',
  'watch_pending',
  'watching',
  'refreshing',
  'insufficient_evidence',
  'failed',
] as const;
export type MonitorProductStatus = (typeof MONITOR_PRODUCT_STATUSES)[number];

export const MONITOR_CREATE_HINTS = ['topic_may_be_narrow', 'coverage_weak'] as const;
export type MonitorCreateHint = (typeof MONITOR_CREATE_HINTS)[number];

export function normalizeMonitorCreateHints(raw: unknown): MonitorCreateHint[] {
  if (!Array.isArray(raw)) return [];
  const out: MonitorCreateHint[] = [];
  for (const v of raw) {
    if ((MONITOR_CREATE_HINTS as readonly string[]).includes(String(v)) && !out.includes(v as MonitorCreateHint)) {
      out.push(v as MonitorCreateHint);
    }
  }
  return out;
}

@Schema({ _id: false })
export class MonitorTopicScope {
  @Prop({ type: [String], default: [] })
  focus: string[];

  @Prop({ type: [String], default: [] })
  exclude: string[];

  @Prop({ default: '', trim: true, maxlength: 1000 })
  notes: string;
}

export const MonitorTopicScopeSchema = SchemaFactory.createForClass(MonitorTopicScope);

@Schema({ _id: false })
export class MonitorSourceBinding {
  @Prop({ type: Types.ObjectId, ref: 'Source', required: true })
  sourceId: Types.ObjectId;

  @Prop({ type: String, enum: MONITOR_SOURCE_ROLES, default: 'reference_source' })
  role: MonitorSourceRole;

  @Prop({ type: String, enum: MONITOR_FEED_STRICTNESS_VALUES, default: 'filtered' })
  feedStrictness: MonitorFeedStrictness;
}

export const MonitorSourceBindingSchema = SchemaFactory.createForClass(MonitorSourceBinding);

@Schema({ _id: false })
export class MonitorJudge {
  @Prop({ type: Number, default: DEFAULT_MONITOR_JUDGE.quoteMaxLength })
  quoteMaxLength: number;

  @Prop({ default: '', trim: true, maxlength: 2000 })
  criteriaPrompt: string;
}

export const MonitorJudgeSchema = SchemaFactory.createForClass(MonitorJudge);

@Schema({ _id: false })
export class MonitorTitleI18n {
  @Prop({ trim: true, maxlength: 200 })
  en?: string;

  @Prop({ trim: true, maxlength: 200 })
  'zh-CN'?: string;

  @Prop({ trim: true, maxlength: 200 })
  ja?: string;

  @Prop({ trim: true, maxlength: 200 })
  ko?: string;
}

export const MonitorTitleI18nSchema = SchemaFactory.createForClass(MonitorTitleI18n);

@Schema({ _id: false })
export class MonitorDescriptionI18n {
  @Prop({ trim: true, maxlength: 4000 })
  en?: string;

  @Prop({ trim: true, maxlength: 4000 })
  'zh-CN'?: string;

  @Prop({ trim: true, maxlength: 4000 })
  ja?: string;

  @Prop({ trim: true, maxlength: 4000 })
  ko?: string;
}

export const MonitorDescriptionI18nSchema = SchemaFactory.createForClass(MonitorDescriptionI18n);

@Schema({ _id: false })
export class MonitorSemanticFacet {
  @Prop({ type: String, enum: SEMANTIC_FACET_KINDS, required: true })
  kind: SemanticFacetKind;

  @Prop({ required: true, trim: true, maxlength: 500 })
  text: string;
}

export const MonitorSemanticFacetSchema = SchemaFactory.createForClass(MonitorSemanticFacet);

@Schema({ timestamps: true })
export class Monitor {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  /** Official shared monitor (system user owner; subscribers share pipeline) */
  @Prop({ type: Boolean, default: false, index: true })
  isOfficial: boolean;

  /** Official catalog sort order (lower first); meaningful only when isOfficial */
  @Prop({ type: Number, default: 0 })
  displayOrder: number;

  @Prop({ type: String, enum: PUBLIC_MONITOR_CATEGORIES, default: 'other' })
  publicCategory: PublicMonitorCategory;

  /** Official monitor pause: when non-null, excluded from eval recall */
  @Prop({ type: Date, default: null })
  pausedAt: Date | null;

  /** Official monitor i18n titles (list/push resolved by subscriber locale) */
  @Prop({ type: MonitorTitleI18nSchema, default: () => ({}) })
  titleI18n: MonitorTitleI18n;

  /** Official monitor i18n descriptions (catalog/list by subscriber locale) */
  @Prop({ type: MonitorDescriptionI18nSchema, default: () => ({}) })
  descriptionI18n: MonitorDescriptionI18n;

  @Prop({ required: true, trim: true, maxlength: 200 })
  title: string;

  @Prop({ required: true, trim: true, maxlength: 4000 })
  description: string;

  @Prop({ default: '', trim: true, maxlength: 2000 })
  topicPrompt: string;

  @Prop({ type: MonitorTopicScopeSchema, default: () => ({ focus: [], exclude: [], notes: '' }) })
  topicScope: MonitorTopicScope;

  @Prop({ type: [String], default: [] })
  keywords: string[];

  @Prop({ type: [String], default: [] })
  entities: string[];

  /** Product-type slug (ops catalog); wake copy and default final-judge profile */
  @Prop({ type: String, default: 'industry_theme', trim: true, maxlength: 64, index: true })
  monitorType: string;

  /**
   * Denormalized projection of unique `sourceBindings.sourceId` values.
   * Always sync from bindings on create / patch sources / rebuild — do not treat as independent.
   */
  @Prop({ type: [{ type: Types.ObjectId, ref: 'Source' }], default: [] })
  sourceIds: Types.ObjectId[];

  @Prop({ type: [MonitorSourceBindingSchema], default: [] })
  sourceBindings: MonitorSourceBinding[];

  @Prop({
    type: String,
    enum: MONITOR_SOURCE_COVERAGE_STATUSES,
    default: 'ready',
    index: true,
  })
  sourceCoverageStatus: MonitorSourceCoverageStatus;

  @Prop({ type: Number, default: 0.45 })
  minCosine: number;

  /** Final-judge config (wake LLM: quote + criteriaPrompt) */
  @Prop({
    type: MonitorJudgeSchema,
    required: true,
    default: () => ({ ...DEFAULT_MONITOR_JUDGE }),
  })
  judge: MonitorJudgeSettings;

  /**
   * Wake-strategy snapshot at create time;
   * "restore create-time policy" writes back to judge.criteriaPrompt.
   */
  @Prop({ default: '', trim: true, maxlength: 2000 })
  criteriaPromptDefault: string;

  /** Async create: processing → ready | failed; default ready */
  @Prop({
    type: String,
    enum: ['processing', 'ready', 'failed'],
    default: 'ready',
    index: true,
  })
  createStatus: string;

  @Prop({
    type: String,
    enum: [
      'understand',
      'describe',
      'sources',
      'embedding',
      'saving',
      'backfill',
      'bootstrap',
      'done',
    ],
    default: 'done',
  })
  createStep: string;

  @Prop({ default: '', trim: true, maxlength: 500 })
  createError: string;

  /** User-facing product progress; separate from createStatus / baselineStatus. */
  @Prop({
    type: String,
    enum: MONITOR_PRODUCT_STATUSES,
    default: 'watching',
    index: true,
  })
  productStatus: MonitorProductStatus;

  /**
   * Create-phase user hints (not errors):
   * topic_may_be_narrow=no relevant coverage in corpus recently.
   * coverage_weak=weak source coverage (no qualified primary or idle).
   * bootstrap clears topic_may_be_narrow after enough evidence; coverage_weak clears when coverage becomes ready.
   */
  @Prop({ type: [String], enum: MONITOR_CREATE_HINTS, default: [] })
  createHints: MonitorCreateHint[];

  /**
   * Cold-start baseline: pending=backfill; catching_up=first social sources awaiting sync; ready=caught up; empty=scanned, no development; limited=timeout/partial/async backfill incomplete.
   * Legacy docs without field treated as ready.
   */
  @Prop({
    type: String,
    enum: ['pending', 'catching_up', 'ready', 'empty', 'limited'],
    default: 'ready',
    index: true,
  })
  baselineStatus: string;

  /** Phase-2 catch-up: social source IDs waiting for first fetch */
  @Prop({ type: [{ type: Types.ObjectId, ref: 'Source' }], default: [] })
  baselineCatchupSourceIds: Types.ObjectId[];

  /** Phase-2 catch-up hard deadline (set on catching_up; cleared after settlement) */
  @Prop({ type: Date, default: null })
  baselineCatchupUntil: Date | null;

  /**
   * When create baseline (or baseline failure wrap-up) finished.
   * Skips second card write for items ingested before seed done then demoted to historical; explicit reindex historical unaffected.
   */
  @Prop({ type: Date, default: null })
  historySeededAt: Date | null;

  @Prop({ type: [MonitorSemanticFacetSchema], default: [] })
  semanticFacets: MonitorSemanticFacet[];

  /** Owned monitor: instant email alerts (Pro + verified email); default false */
  @Prop({ type: Boolean, default: false })
  emailOnDevelopmentUpdate: boolean;

  /** Heng-generated monitor cover public URL */
  @Prop({ type: String, default: '', trim: true, maxlength: 2048 })
  coverImageUrl: string;

  /**
   * Internal tracking contract: state_change | activity | threshold.
   * Inferred by Heng; defines what counts as development and when to update current state.
   */
  @Prop({
    type: String,
    enum: MONITOR_TRACK_MODES,
    default: 'state_change',
    index: true,
  })
  trackMode: MonitorTrackMode;

  /** Notify policy: all | important | off. */
  @Prop({
    type: String,
    enum: MONITOR_NOTIFY_POLICIES,
    default: 'important',
  })
  notifyPolicy: MonitorNotifyPolicy;

  /** Last monitor_coverage_repair run (7-day throttle) */
  @Prop({ type: Date, default: null, index: true })
  coverageRepairAt: Date | null;

  @Prop({ type: Date, default: null })
  deletedAt: Date | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export const MonitorSchema = SchemaFactory.createForClass(Monitor);

/** Normalize legacy enum values (science/news/…) before validate so save is not blocked by enum */
MonitorSchema.pre('validate', function (next) {
  this.publicCategory = normalizePublicMonitorCategory(this.publicCategory);
  next();
});

MonitorSchema.index({ userId: 1, deletedAt: 1, createdAt: -1 });
MonitorSchema.index({ sourceIds: 1, createStatus: 1, deletedAt: 1 });
MonitorSchema.index({ 'sourceBindings.sourceId': 1, 'sourceBindings.role': 1 });
MonitorSchema.index({ isOfficial: 1, deletedAt: 1, displayOrder: 1, createdAt: -1 });
