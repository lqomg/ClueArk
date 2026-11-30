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

  /** Original evidence excerpt; LLM must not rewrite facts */
  @Prop({ required: true, trim: true, maxlength: 4000 })
  quote: string;

  @Prop({ default: '', trim: true, maxlength: 16 })
  quoteLocale: string;

  @Prop({ default: '', trim: true, maxlength: 4000 })
  translatedQuote: string;

  /** Linked development (wake path); notifications prefer development copy over quote */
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
   * Compatibility audit field: current main path is mostly llm_wake / keyword_hit.
   * Use urgencyScore for urgency (v4: display tier encoded from new/delta × importance; source role does not cut tiers).
   */
  @Prop({ type: String, enum: ALERT_REASON_CODES, required: true, index: true })
  reasonCode: AlertReasonCode;

  /** Explainable urgency 0..1; null on legacy documents */
  @Prop({ type: Number, default: null, min: 0, max: 1, index: true })
  urgencyScore: number | null;

  @Prop({ type: String, default: null, trim: true, maxlength: 16 })
  urgencyVersion: string | null;

  @Prop({ type: UrgencyBreakdownSchema, default: null })
  urgencyBreakdown: UrgencyBreakdown | null;

  /** e.g. monitorId:clusterId or monitorId:feedItemId */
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

  /** Corresponding monitor_gate_decisions document for alert → audit navigation */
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
