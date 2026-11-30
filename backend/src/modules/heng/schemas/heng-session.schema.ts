import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import {
  HENG_ACTIVITY_ENTITY_ID_MAX,
  HENG_ACTIVITY_ENTITY_KIND_MAX,
  HENG_ACTIVITY_ENTITY_LABEL_MAX,
  HENG_ACTIVITY_ID_MAX,
  HENG_ACTIVITY_LINK_TITLE_MAX,
  HENG_ACTIVITY_QUERY_MAX,
  HENG_ACTIVITY_SUMMARY_MAX,
  HENG_ACTIVITY_TOOL_MAX,
  HENG_ACTIVITY_URL_MAX,
  HENG_OPTION_DETAIL_MAX,
  HENG_OPTION_ID_MAX,
  HENG_OPTION_LABEL_MAX,
  HENG_QUESTION_HINT_MAX,
  HENG_QUESTION_ID_MAX,
  HENG_QUESTION_PROMPT_MAX,
} from '../heng-session.limits';

export type HengSessionStatus = 'active' | 'completed' | 'failed';

@Schema({ _id: false })
export class HengActivityLink {
  /** Link display label (not url; clip on write) */
  @Prop({ type: String, default: '', maxlength: HENG_ACTIVITY_LINK_TITLE_MAX })
  title: string;

  @Prop({ type: String, default: '', maxlength: HENG_ACTIVITY_URL_MAX })
  url: string;
}

export const HengActivityLinkSchema = SchemaFactory.createForClass(HengActivityLink);

@Schema({ _id: false })
export class HengActivityEntity {
  @Prop({ type: String, default: '', maxlength: HENG_ACTIVITY_ENTITY_ID_MAX })
  id: string;

  @Prop({ type: String, default: '', maxlength: HENG_ACTIVITY_ENTITY_LABEL_MAX })
  label: string;

  @Prop({ type: String, default: '', maxlength: HENG_ACTIVITY_URL_MAX })
  avatarUrl: string;

  @Prop({ type: String, default: '', maxlength: HENG_ACTIVITY_ENTITY_KIND_MAX })
  kind: string;
}

export const HengActivityEntitySchema = SchemaFactory.createForClass(HengActivityEntity);

@Schema({ _id: false })
export class HengActivity {
  @Prop({ type: String, required: true, maxlength: HENG_ACTIVITY_ID_MAX })
  id: string;

  @Prop({ type: String, required: true, maxlength: HENG_ACTIVITY_TOOL_MAX })
  tool: string;

  @Prop({ type: String, enum: ['start', 'done'], default: 'done' })
  phase: 'start' | 'done';

  @Prop({ type: String, default: '', maxlength: HENG_ACTIVITY_QUERY_MAX })
  query: string;

  @Prop({ type: String, default: '', maxlength: HENG_ACTIVITY_URL_MAX })
  url: string;

  @Prop({ type: [HengActivityLinkSchema], default: [] })
  links: HengActivityLink[];

  @Prop({ type: [HengActivityEntitySchema], default: [] })
  entities: HengActivityEntity[];

  @Prop({ type: String, default: '', maxlength: HENG_ACTIVITY_SUMMARY_MAX })
  summary: string;

  @Prop({ type: Boolean, default: true })
  ok: boolean;
}

export const HengActivitySchema = SchemaFactory.createForClass(HengActivity);

@Schema({ _id: false })
export class HengChoiceOption {
  @Prop({ type: String, required: true, maxlength: HENG_OPTION_ID_MAX })
  id: string;

  @Prop({ type: String, required: true, maxlength: HENG_OPTION_LABEL_MAX })
  label: string;

  @Prop({ type: String, default: '', maxlength: HENG_OPTION_DETAIL_MAX })
  detail: string;
}

export const HengChoiceOptionSchema = SchemaFactory.createForClass(HengChoiceOption);

@Schema({ _id: false })
export class HengQuestion {
  @Prop({ type: String, required: true, maxlength: HENG_QUESTION_ID_MAX })
  id: string;

  @Prop({ type: String, required: true, maxlength: HENG_QUESTION_PROMPT_MAX })
  prompt: string;

  @Prop({ type: String, default: '', maxlength: HENG_QUESTION_HINT_MAX })
  hint: string;

  @Prop({ type: String, enum: ['single', 'multi'], required: true })
  selection: 'single' | 'multi';

  @Prop({ type: [HengChoiceOptionSchema], default: [] })
  options: HengChoiceOption[];
}

export const HengQuestionSchema = SchemaFactory.createForClass(HengQuestion);

@Schema({ _id: false })
export class HengMessage {
  @Prop({ type: String, enum: ['user', 'assistant'], required: true })
  role: 'user' | 'assistant';

  @Prop({ type: String, required: true, trim: true, maxlength: 8000 })
  text: string;

  @Prop({ type: [HengActivitySchema], default: [] })
  activities: HengActivity[];

  @Prop({ type: [HengQuestionSchema], default: [] })
  questions: HengQuestion[];

  @Prop({ type: Date, default: () => new Date() })
  createdAt: Date;
}

export const HengMessageSchema = SchemaFactory.createForClass(HengMessage);

@Schema({ timestamps: true, collection: 'heng_sessions' })
export class HengSession {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({
    type: String,
    enum: ['active', 'completed', 'failed'],
    default: 'active',
    index: true,
  })
  status: HengSessionStatus;

  @Prop({ type: [HengMessageSchema], default: [] })
  messages: HengMessage[];

  @Prop({ type: Types.ObjectId, ref: 'Monitor', default: null })
  monitorId: Types.ObjectId | null;

  @Prop({ type: String, default: '', trim: true, maxlength: 1000 })
  lastError: string;

  /**
   * Whether messageStream is still running this turn (including after client SSE disconnect).
   * Clients poll this after disconnect to avoid false network errors.
   */
  @Prop({ type: Boolean, default: false })
  turnRunning: boolean;

  /** organize_baseline in-progress step; cleared after this turn */
  @Prop({ type: [String], default: [] })
  baselineProgress: string[];

  /** Soft delete: hidden from list/read; does not delete linked monitor */
  @Prop({ type: Date, default: null, index: true })
  deletedAt: Date | null;
}

export type HengSessionDocument = HydratedDocument<HengSession>;
export const HengSessionSchema = SchemaFactory.createForClass(HengSession);
HengSessionSchema.index({ userId: 1, updatedAt: -1 });
HengSessionSchema.index({ userId: 1, deletedAt: 1, updatedAt: -1 });
