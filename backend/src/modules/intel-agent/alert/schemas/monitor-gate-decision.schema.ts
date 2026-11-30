import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import type { AlertNotificationMode } from './monitor-alert.schema';
import { ALERT_NOTIFICATION_MODES } from './monitor-alert.schema';

export type MonitorGateDecisionDocument = HydratedDocument<MonitorGateDecision>;

export const GATE_FINAL_ACTIONS = ['wake', 'drop'] as const;
export type GateFinalAction = (typeof GATE_FINAL_ACTIONS)[number];

export const GATE_STAGE_NAMES = ['admission', 'llm'] as const;
export type GateStageName = (typeof GATE_STAGE_NAMES)[number];

@Schema({ _id: false })
export class GateDecisionStage {
  @Prop({ type: String, enum: GATE_STAGE_NAMES, required: true })
  stage: GateStageName;

  @Prop({ required: true, trim: true, maxlength: 32 })
  action: string;

  @Prop({ default: '', trim: true, maxlength: 64 })
  reasonCode: string;

  @Prop({ default: '', trim: true, maxlength: 500 })
  reasonText: string;

  @Prop({ type: Number, default: null })
  score: number | null;

  @Prop({ default: '', trim: true, maxlength: 16 })
  band: string;
}

export const GateDecisionStageSchema = SchemaFactory.createForClass(GateDecisionStage);

@Schema({ _id: false })
export class GateDecisionLlmMeta {
  @Prop({ default: '', trim: true, maxlength: 16 })
  action: string;

  @Prop({ default: '', trim: true, maxlength: 500 })
  reason: string;

  @Prop({ default: '', trim: true, maxlength: 64 })
  promptHash: string;

  @Prop({ default: '', trim: true, maxlength: 32 })
  callLogId: string;

  @Prop({ type: Number, default: null })
  latencyMs: number | null;

  @Prop({ type: Boolean, default: false })
  failed: boolean;

  /** LLM judged whether in topicScope; null when missing */
  @Prop({ type: Boolean, default: null })
  inScope: boolean | null;

  /** wake forced downgraded to drop due to out_of_scope */
  @Prop({ type: Boolean, default: false })
  scopeForced: boolean;

  /** Precision Tribunal: whether state changed; null when missing */
  @Prop({ type: Boolean, default: null })
  isStateChange: boolean | null;

  /** In hard mode, wake forced downgraded to drop due to not_state_change */
  @Prop({ type: Boolean, default: false })
  stateChangeForced: boolean;
}

export const GateDecisionLlmMetaSchema = SchemaFactory.createForClass(GateDecisionLlmMeta);

@Schema({ timestamps: true, collection: 'monitor_gate_decisions' })
export class MonitorGateDecision {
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

  @Prop({ type: String, enum: GATE_FINAL_ACTIONS, required: true, index: true })
  finalAction: GateFinalAction;

  @Prop({ type: [GateDecisionStageSchema], default: [] })
  stages: GateDecisionStage[];

  @Prop({ default: '', trim: true, maxlength: 32 })
  sourceRole: string;

  @Prop({ type: Types.ObjectId, ref: 'MonitorAlert', default: null })
  alertId: Types.ObjectId | null;

  @Prop({ type: GateDecisionLlmMetaSchema, default: null })
  llm: GateDecisionLlmMeta | null;

  /** Recall Governor forced into review (skip semantic final drop) */
  @Prop({ type: Boolean, default: false, index: true })
  recallForced: boolean;

  @Prop({
    type: String,
    enum: ALERT_NOTIFICATION_MODES,
    default: 'realtime',
  })
  notificationMode: AlertNotificationMode;

  @Prop({ default: '', trim: true, maxlength: 300 })
  itemTitle: string;

  @Prop({ type: Date, default: null })
  itemPublishedAt: Date | null;

  @Prop({ default: '', trim: true, maxlength: 200 })
  sourceDisplayName: string;

  @Prop({ type: [String], default: [] })
  recallOrigins: string[];

  @Prop({ type: String, default: null, trim: true, maxlength: 16 })
  facetKind: string | null;

  @Prop({ type: Number, default: null, min: 0, max: 1 })
  facetScore: number | null;

  @Prop({ type: String, enum: ['admitted', 'missed', null], default: null })
  admissionOutcome: 'admitted' | 'missed' | null;

  /** TTL anchor: written with createdAt; auto-expires after 90 days */
  @Prop({ type: Date, required: true })
  expireAt: Date;
}

export const MonitorGateDecisionSchema = SchemaFactory.createForClass(MonitorGateDecision);
MonitorGateDecisionSchema.index({ monitorId: 1, createdAt: -1 });
MonitorGateDecisionSchema.index({ monitorId: 1, finalAction: 1, createdAt: -1 });
MonitorGateDecisionSchema.index(
  { monitorId: 1, feedItemId: 1, notificationMode: 1 },
  { unique: true },
);
/** 90-day TTL */
MonitorGateDecisionSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });
