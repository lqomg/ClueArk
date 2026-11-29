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

  /** 官方共享监控（挂系统用户下；订阅者共享管线） */
  @Prop({ type: Boolean, default: false, index: true })
  isOfficial: boolean;

  /** 官方目录展示顺序，越小越靠前；仅 isOfficial 时有意义 */
  @Prop({ type: Number, default: 0 })
  displayOrder: number;

  @Prop({ type: String, enum: PUBLIC_MONITOR_CATEGORIES, default: 'other' })
  publicCategory: PublicMonitorCategory;

  /** 官方监控暂停：非 null 时评估召回排除 */
  @Prop({ type: Date, default: null })
  pausedAt: Date | null;

  /** 官方监控多语言标题（列表/推送按订阅者 locale 解析） */
  @Prop({ type: MonitorTitleI18nSchema, default: () => ({}) })
  titleI18n: MonitorTitleI18n;

  /** 官方监控多语言描述（目录卡/列表按订阅者 locale 解析） */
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

  /** 产品类型 slug（运营目录）；叫醒文案与默认终审画像 */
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

  /** 终审配置（叫醒 LLM：quote + criteriaPrompt） */
  @Prop({
    type: MonitorJudgeSchema,
    required: true,
    default: () => ({ ...DEFAULT_MONITOR_JUDGE }),
  })
  judge: MonitorJudgeSettings;

  /**
   * 创建时生成的叫醒策略快照；
   * 「恢复创建时策略」写回 judge.criteriaPrompt。
   */
  @Prop({ default: '', trim: true, maxlength: 2000 })
  criteriaPromptDefault: string;

  /** 异步创建：processing → ready | failed；缺省 ready */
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

  /** 用户产品进度；与 createStatus / baselineStatus 分离。 */
  @Prop({
    type: String,
    enum: MONITOR_PRODUCT_STATUSES,
    default: 'watching',
    index: true,
  })
  productStatus: MonitorProductStatus;

  /**
   * 创建期面向用户的提示码（非错误）：
   * topic_may_be_narrow=库内近期无相关报道。
   * coverage_weak=信源覆盖偏弱（无合格一手或空转）。
   * bootstrap 找到足够证据后清除 topic_may_be_narrow；覆盖变 ready 时清除 coverage_weak。
   */
  @Prop({ type: [String], enum: MONITOR_CREATE_HINTS, default: [] })
  createHints: MonitorCreateHint[];

  /**
   * 冷启动基线：pending=回填中；catching_up=首次接入社交源待同步；ready=已追齐；empty=扫过无进展；limited=超时/部分/异步补齐未完成。
   * 历史无字段时按 ready 解释。
   */
  @Prop({
    type: String,
    enum: ['pending', 'catching_up', 'ready', 'empty', 'limited'],
    default: 'ready',
    index: true,
  })
  baselineStatus: string;

  /** 二阶段追赶等待完成首抓的社交信源 ID 列表 */
  @Prop({ type: [{ type: Types.ObjectId, ref: 'Source' }], default: [] })
  baselineCatchupSourceIds: Types.ObjectId[];

  /** 二阶段追赶硬超时截止时刻（进入 catching_up 时写入，结算后置空） */
  @Prop({ type: Date, default: null })
  baselineCatchupUntil: Date | null;

  /**
   * 创建基线（或基线失败收尾）完成时刻。
   * 用于跳过「种子完成前已入库、又被降级成 historical」的二次写卡；显式 reindex historical 不受限。
   */
  @Prop({ type: Date, default: null })
  historySeededAt: Date | null;

  @Prop({ type: [MonitorSemanticFacetSchema], default: [] })
  semanticFacets: MonitorSemanticFacet[];

  /** 自建监控：是否发即时邮件提醒（Pro + 已绑邮箱）；缺省 false */
  @Prop({ type: Boolean, default: false })
  emailOnDevelopmentUpdate: boolean;

  /** 衡生成的专题封面公开 URL */
  @Prop({ type: String, default: '', trim: true, maxlength: 2048 })
  coverImageUrl: string;

  /**
   * 内部追踪契约：state_change | activity | threshold。
   * 由衡推断；决定什么算进展、何时更新当前态。
   */
  @Prop({
    type: String,
    enum: MONITOR_TRACK_MODES,
    default: 'state_change',
    index: true,
  })
  trackMode: MonitorTrackMode;

  /** 提醒策略：all | important | off。 */
  @Prop({
    type: String,
    enum: MONITOR_NOTIFY_POLICIES,
    default: 'important',
  })
  notifyPolicy: MonitorNotifyPolicy;

  /** 最近一次 monitor_coverage_repair 执行时刻（7 天节流） */
  @Prop({ type: Date, default: null, index: true })
  coverageRepairAt: Date | null;

  @Prop({ type: Date, default: null })
  deletedAt: Date | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export const MonitorSchema = SchemaFactory.createForClass(Monitor);

/** 存量旧枚举（science/news/…）在校验前归一，避免 save 被 enum 拦下 */
MonitorSchema.pre('validate', function (next) {
  this.publicCategory = normalizePublicMonitorCategory(this.publicCategory);
  next();
});

MonitorSchema.index({ userId: 1, deletedAt: 1, createdAt: -1 });
MonitorSchema.index({ sourceIds: 1, createStatus: 1, deletedAt: 1 });
MonitorSchema.index({ 'sourceBindings.sourceId': 1, 'sourceBindings.role': 1 });
MonitorSchema.index({ isOfficial: 1, deletedAt: 1, displayOrder: 1, createdAt: -1 });
