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

  /** 客户端生成并持久化保存的设备 ID，用于同一设备的 upsert */
  @Prop({ required: true, trim: true, maxlength: 128 })
  deviceId: string;

  @Prop({ type: String, enum: DEVICE_PLATFORMS, required: true, index: true })
  platform: DevicePlatform;

  @Prop({ type: String, enum: DEVICE_CHANNELS, required: true })
  channel: DeviceChannel;

  /** FCM token，仅 channel=fcm 时需要；其它通道可空 */
  @Prop({ default: '', trim: true, maxlength: 512 })
  token: string;

  @Prop({ default: true })
  enabled: boolean;

  /** 该设备是否允许接收通知；用户可单独关闭 */
  @Prop({ default: true })
  notificationEnabled: boolean;

  @Prop({ default: '', trim: true, maxlength: 64 })
  appVersion: string;

  @Prop({ default: '', trim: true, maxlength: 64 })
  osVersion: string;

  @Prop({ type: Date, default: () => new Date(), index: true })
  lastSeenAt: Date;

  /** 最近一次推送永久失败原因（如 NotRegistered）；成功重注册后清空 */
  @Prop({ default: '', trim: true, maxlength: 200 })
  lastPushError: string;

  /** token 被判定永久失效的时刻；成功重注册后清空 */
  @Prop({ type: Date, default: null })
  tokenInvalidAt: Date | null;
}

export const UserDeviceSchema = SchemaFactory.createForClass(UserDevice);

// 同一用户同一 deviceId 唯一，避免重复注册
UserDeviceSchema.index({ userId: 1, deviceId: 1 }, { unique: true });
// 推送目标查询索引：常用 `find({ userId, enabled, notificationEnabled })`
UserDeviceSchema.index({ userId: 1, enabled: 1, notificationEnabled: 1 });
// 按 channel+token 查询（例如 FCM 失效后批量标记）
UserDeviceSchema.index({ channel: 1, token: 1 });
