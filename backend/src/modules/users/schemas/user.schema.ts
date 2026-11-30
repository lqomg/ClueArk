import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { USER_ROLE, USER_ROLE_VALUES, type UserRole } from '../user-role';

export type { UserRole };

export type UserDocument = User & Document;

@Schema({ timestamps: true })
export class User {
  /** Email login/OAuth binding; phone-only users may omit (sparse unique) */
  @Prop({ unique: true, sparse: true, lowercase: true, trim: true })
  email?: string;

  /** Mainland China mobile: store 11 digits only */
  @Prop({ unique: true, sparse: true, trim: true })
  phone?: string;

  @Prop({ required: true, trim: true })
  username: string;

  /** Local password login; OAuth users may have no password */
  @Prop({ select: false })
  password?: string;

  /** Google OAuth `sub`; fast lookup when bound to an email account */
  @Prop({ trim: true, sparse: true, unique: true })
  googleSub?: string;

  /** Apple Sign In `sub`; fast lookup when bound to an email account */
  @Prop({ trim: true, sparse: true, unique: true })
  appleSub?: string;

  /** Last password change; invalidates JWTs issued before it */
  @Prop({ type: Date })
  passwordChangedAt?: Date;

  @Prop({ default: true })
  isActive: boolean;

  @Prop({ type: String, enum: [...USER_ROLE_VALUES], default: USER_ROLE.User, index: true })
  role: UserRole;

  /** IANA timezone for display and calendar-day buckets; API still returns UTC instants */
  @Prop({ required: true, default: 'Asia/Shanghai', trim: true })
  timeZone: string;

  /** UI and LLM-derived content locale (en | zh-CN | ja | ko) */
  @Prop({ type: String, required: true, enum: ['en', 'zh-CN', 'ja', 'ko'], default: 'en', trim: true })
  locale: string;

  /**
   * Last authenticated product API access (UTC).
   * Throttled writes on JWT validation for ops activity; not login audit.
   */
  @Prop({ type: Date, index: true })
  lastSeenAt?: Date;
}

export const UserSchema = SchemaFactory.createForClass(User);
