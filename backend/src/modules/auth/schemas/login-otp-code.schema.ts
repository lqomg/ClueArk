import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type LoginOtpCodeDocument = LoginOtpCode & Document;

/** Short code for passwordless email-OTP login */
@Schema({ timestamps: true, collection: 'login_otp_codes' })
export class LoginOtpCode {
  @Prop({ required: true, lowercase: true, trim: true })
  email: string;

  @Prop({ required: true })
  code: string;

  @Prop({ required: true })
  expiresAt: Date;

  @Prop({ default: false })
  consumed: boolean;

  /** Failed attempts counter; void all active codes for email when cap hit (anti brute force) */
  @Prop({ default: 0 })
  attempts: number;
}

export const LoginOtpCodeSchema = SchemaFactory.createForClass(LoginOtpCode);

LoginOtpCodeSchema.index({ email: 1, createdAt: -1 });
LoginOtpCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
