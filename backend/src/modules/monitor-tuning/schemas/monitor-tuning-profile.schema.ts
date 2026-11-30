import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type MonitorTuningProfileDocument = HydratedDocument<MonitorTuningProfile>;

/** Ops monitor tuning: vector recall text only; developments/notifications use judge + authorDevelopment */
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
