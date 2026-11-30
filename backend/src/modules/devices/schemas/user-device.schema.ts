import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import {
  DEVICE_CHANNELS,
  DEVICE_PLATFORMS,
  type DeviceChannel,
  type DevicePlatform,
} from '../device.constants';

export type UserDeviceDocument = HydratedDocument<UserDevice>;

@Schema({ timestamps: true, collection: 'user_devices' })
export class UserDevice {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  /** Client-generated persistent device id for upsert on same device */
  @Prop({ required: true, trim: true, maxlength: 128 })
  deviceId: string;

  @Prop({ type: String, enum: DEVICE_PLATFORMS, required: true, index: true })
  platform: DevicePlatform;

  @Prop({ type: String, enum: DEVICE_CHANNELS, required: true })
  channel: DeviceChannel;

  /** FCM token required only when channel=fcm; optional for other channels */
  @Prop({ default: '', trim: true, maxlength: 512 })
  token: string;

  @Prop({ default: true })
  enabled: boolean;

  /** Whether this device accepts notifications; user can disable */
  @Prop({ default: true })
  notificationEnabled: boolean;

  @Prop({ default: '', trim: true, maxlength: 64 })
  appVersion: string;

  @Prop({ default: '', trim: true, maxlength: 64 })
  osVersion: string;

  @Prop({ type: Date, default: () => new Date(), index: true })
  lastSeenAt: Date;

  /** Last permanent push failure reason (e.g. NotRegistered); cleared after re-register */
  @Prop({ default: '', trim: true, maxlength: 200 })
  lastPushError: string;

  /** When the push token was marked permanently invalid; cleared after successful re-register */
  @Prop({ type: Date, default: null })
  tokenInvalidAt: Date | null;
}

export const UserDeviceSchema = SchemaFactory.createForClass(UserDevice);

// Unique (userId, deviceId) to avoid duplicate registration
UserDeviceSchema.index({ userId: 1, deviceId: 1 }, { unique: true });
// Push target index: `find({ userId, enabled, notificationEnabled })`
UserDeviceSchema.index({ userId: 1, enabled: 1, notificationEnabled: 1 });
// Query by channel+token (e.g. bulk mark after FCM invalidation)
UserDeviceSchema.index({ channel: 1, token: 1 });
