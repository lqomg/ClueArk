import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type MonitorTuningProfileDocument = HydratedDocument<MonitorTuningProfile>;

/** 运营侧监控调优：仅影响向量召回文本；进展/通知由 monitor.judge + authorDevelopment 负责 */
@Schema({ timestamps: true, collection: 'monitor_tuning_profiles' })
export class MonitorTuningProfile {
  @Prop({ type: Types.ObjectId, ref: 'Monitor', required: true, unique: true, index: true })
  monitorId: Types.ObjectId;

  @Prop({ type: Number, default: 1, min: 1 })
  version: number;

  @Prop({ type: [String], default: [] })
  extraEntities: string[];

  @Prop({ type: [String], default: [] })
  extraKeywords: string[];

  @Prop({ default: '', trim: true, maxlength: 2000 })
  vectorAddendum: string;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  updatedBy: Types.ObjectId | null;
}

export const MonitorTuningProfileSchema = SchemaFactory.createForClass(MonitorTuningProfile);
