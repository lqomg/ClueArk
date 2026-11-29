import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SYSTEM_SETTINGS_KEY } from '../system-settings.defaults';

export type SystemSettingsDocument = SystemSettings & Document;

@Schema({ timestamps: true, collection: 'system_settings' })
export class SystemSettings {
  @Prop({ type: String, required: true, unique: true, default: SYSTEM_SETTINGS_KEY })
  key: string;

  @Prop({ type: Number, default: 1 })
  version: number;

  @Prop({ type: Object, required: true })
  settings: Record<string, unknown>;
}

export const SystemSettingsSchema = SchemaFactory.createForClass(SystemSettings);
