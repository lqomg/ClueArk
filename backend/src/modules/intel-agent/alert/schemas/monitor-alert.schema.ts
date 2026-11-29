import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
export type MonitorAlertDocument = HydratedDocument<MonitorAlert>;

export const ALERT_REASON_CODES = [
  'primary_authored',
  'event_signal',
  'keyword_hit',
  'company_primary',
  'bootstrap_backfill',
  'llm_wake',
] as const;
export type AlertReasonCode = (typeof ALERT_REASON_CODES)[number];

export const ALERT_NOTIFICATION_MODES = ['realtime', 'historical_backfill'] as const;
export type AlertNotificationMode = (typeof ALERT_NOTIFICATION_MODES)[number];

@Schema({ _id: false })
export class UrgencyBreakdown {
  @Prop({ type: Number, required: true, min: 0, max: 1 })
  eventImpact: number;

  @Prop({ type: Number, required: true, min: 0, max: 1 })
  sourceAuthority: number;

  @Prop({ type: Number, required: true, min: 0, max: 1 })
  semanticRelevance: number;

  @Prop({ type: Number, required: true, min: 0, max: 1 })
  timeliness: number;

  @Prop({ type: Number, required: true, min: 0, max: 1 })
  directSignal: number;
}

export const UrgencyBreakdownSchema = SchemaFactory.createForClass(UrgencyBreakdown);

@Schema({ timestamps: true, collection: 'monitor_alerts' })
export class MonitorAlert {
  @Prop({ type: Types.ObjectId, ref: 'Monitor', required: true, index: true })
  monitorId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'FeedItem', required: true, index: true })
  feedItemId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Source', required: true, index: true })
  sourceId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'FeedItem', default: null, index: true })
  clusterId: Types.ObjectId | null;

  /** 证据原文摘录；禁止 LLM 改写事实 */
  @Prop({ required: true, trim: true, maxlength: 4000 })
  quote: string;

  @Prop({ default: '', trim: true, maxlength: 16 })
  quoteLocale: string;

  @Prop({ default: '', trim: true, maxlength: 4000 })
  translatedQuote: string;

  /** 关联进展（wake 路径）；通知优先用进展文案而非 quote */
  @Prop({ type: Types.ObjectId, ref: 'MonitorDevelopment', default: null, index: true })
  developmentId: Types.ObjectId | null;

  @Prop({ default: '', trim: true, maxlength: 300 })
  developmentTitle: string;

  @Prop({ default: '', trim: true, maxlength: 2000 })
  developmentSummary: string;

  @Prop({ default: '', trim: true, maxlength: 200 })
  sourceDisplayName: string;

  @Prop({ default: '', trim: true, maxlength: 64 })
  authorScreenName: string;

  /**
   * 兼容审计字段：当前主路径多为 llm_wake / keyword_hit。
   * 紧急度请用 urgencyScore（v4：展示档由新建/增量 × importance 编码；信源角色不参与切档）。
   */
  @Prop({ type: String, enum: ALERT_REASON_CODES, required: true, index: true })
  reasonCode: AlertReasonCode;

  /** 可解释紧急度 0..1；旧文档为 null */
  @Prop({ type: Number, default: null, min: 0, max: 1, index: true })
  urgencyScore: number | null;

  @Prop({ type: String, default: null, trim: true, maxlength: 16 })
  urgencyVersion: string | null;

  @Prop({ type: UrgencyBreakdownSchema, default: null })
  urgencyBreakdown: UrgencyBreakdown | null;

  /** 如 monitorId:clusterId 或 monitorId:feedItemId */
  @Prop({ required: true, trim: true, maxlength: 128 })
  dedupeKey: string;

  @Prop({ type: Boolean, default: false, index: true })
  notified: boolean;

  @Prop({ default: '', trim: true, maxlength: 200 })
  suppressReason: string;

  @Prop({
    type: String,
    enum: ALERT_NOTIFICATION_MODES,
    default: 'realtime',
    index: true,
  })
  notificationMode: AlertNotificationMode;

  @Prop({ type: Date, required: true, index: true })
  publishedAt: Date;

  /** 对应 monitor_gate_decisions 文档，便于从告警跳转审计 */
  @Prop({ type: Types.ObjectId, ref: 'MonitorGateDecision', default: null, index: true })
  decisionId: Types.ObjectId | null;
}

export const MonitorAlertSchema = SchemaFactory.createForClass(MonitorAlert);
MonitorAlertSchema.index({ monitorId: 1, publishedAt: -1 });
MonitorAlertSchema.index({ dedupeKey: 1 }, { unique: true });
MonitorAlertSchema.index({ userId: 1, createdAt: -1 });
MonitorAlertSchema.index(
  { suppressReason: 1, notified: 1, updatedAt: 1 },
  { background: true },
);
