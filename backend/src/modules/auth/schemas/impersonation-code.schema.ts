import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ImpersonationCodeDocument = ImpersonationCode & Document;

@Schema({ timestamps: true, collection: 'impersonation_codes' })
export class ImpersonationCode {
  @Prop({ required: true, unique: true, index: true })
  code: string;

  @Prop({ required: true, index: true })
  targetUserId: string;

  @Prop({ required: true })
  adminUserId: string;

  @Prop({ required: true })
  expiresAt: Date;

  @Prop({ default: false })
  consumed: boolean;
}

export const ImpersonationCodeSchema = SchemaFactory.createForClass(ImpersonationCode);

ImpersonationCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
