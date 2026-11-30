import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type LlmCallLogDocument = HydratedDocument<LlmCallLog>;

export const LLM_CALL_LOG_STATUSES = [
  'succeeded',
  'failed',
  'json_invalid',
  'validation_failed',
] as const;

export type LlmCallLogStatus = (typeof LLM_CALL_LOG_STATUSES)[number];

export const LLM_INVOCATION_CONTEXTS = ['job', 'api', 'internal'] as const;

@Schema({ collection: 'llm_call_logs', timestamps: true })
export class LlmCallLog {
  @Prop({ required: true, trim: true, maxlength: 64 })
  task: string;

  @Prop({ type: String, enum: LLM_CALL_LOG_STATUSES, required: true })
  status: LlmCallLogStatus;

  @Prop({ type: String, enum: LLM_INVOCATION_CONTEXTS, required: true, index: true })
  invocationContext: (typeof LLM_INVOCATION_CONTEXTS)[number];

  @Prop({ type: Types.ObjectId, ref: 'Job', default: null, index: true })
  jobId: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'FeedItem', default: null, index: true })
  feedItemId: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'Monitor', default: null, index: true })
  monitorId: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null, index: true })
  userId: Types.ObjectId | null;

  @Prop({ required: true, trim: true, maxlength: 64 })
  providerSlug: string;

  @Prop({ required: true, trim: true, maxlength: 128 })
  model: string;

  @Prop({ type: Number, required: true, min: 0 })
  latencyMs: number;

  @Prop({ type: Number, default: 0, min: 0 })
  callIndex: number;

  @Prop({ default: '', trim: true, maxlength: 8000 })
  errorMessage: string;

  @Prop({ type: Number, default: 0, min: 0 })
  requestSystemChars: number;

  @Prop({ type: Number, default: 0, min: 0 })
  requestUserChars: number;

  @Prop({ default: '', trim: true, maxlength: 128000 })
  requestSystemPreview: string;

  @Prop({ default: '', trim: true, maxlength: 128000 })
  requestUserPreview: string;

  @Prop({ type: Number, default: 0, min: 0 })
  rawResponseChars: number;

  @Prop({ default: '', trim: true, maxlength: 64000 })
  rawResponsePreview: string;
}

export const LlmCallLogSchema = SchemaFactory.createForClass(LlmCallLog);

LlmCallLogSchema.index({ createdAt: -1 });
LlmCallLogSchema.index({ task: 1, status: 1, createdAt: -1 });
LlmCallLogSchema.index({ providerSlug: 1, createdAt: -1 });
