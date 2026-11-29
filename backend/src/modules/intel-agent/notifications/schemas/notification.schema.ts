import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type NotificationDocument = HydratedDocument<Notification>;

export const NOTIFICATION_KINDS = ['alert'] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/** 进展类铃铛：新建卡 vs 旧卡文案更新（缺省按 created） */
export const DEVELOPMENT_EVENTS = ['created', 'updated'] as const;
export type DevelopmentEvent = (typeof DEVELOPMENT_EVENTS)[number];
export const NOTIFICATION_DELIVERY_STATUSES = [
  'inbox',
  'pending',
  'sending',
  'delivered',
  'partial',
  'failed',
] as const;
export type NotificationDeliveryStatus = (typeof NOTIFICATION_DELIVERY_STATUSES)[number];

@Schema({ timestamps: true, collection: 'notifications' })
export class Notification {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Monitor', required: true, index: true })
  monitorId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'MonitorAlert', default: null, index: true })
  alertId: Types.ObjectId | null;

  /** alert:${monitorId}:${clusterOrFeedItem} */
  @Prop({ required: true, trim: true, maxlength: 160 })
  dedupeKey: string;

  @Prop({ type: Types.ObjectId, ref: 'FeedItem', default: null })
  feedItemId: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'FeedItem', default: null, index: true })
  clusterId: Types.ObjectId | null;

  /** 通常为监控标题 */
  @Prop({ required: true, trim: true, maxlength: 300 })
  title: string;

  /** 证据原文截断（推送正文） */
  @Prop({ default: '', trim: true, maxlength: 2000 })
  body: string;

  /**
   * 优先存触发条目的 http(s) 原文 URL；无外链时回退站内路径（客户端勿当「原文」展示）。
   */
  @Prop({ required: true, trim: true, maxlength: 2048 })
  link: string;

  @Prop({ trim: true, maxlength: 200 })
  monitorTitle: string;

  @Prop({
    type: String,
    enum: NOTIFICATION_KINDS,
    default: 'alert',
    index: true,
  })
  notificationKind: NotificationKind;

  /**
   * alert 类：created=新开进展卡；updated=旧卡文案首次进铃铛或刷新。
   */
  @Prop({
    type: String,
    enum: DEVELOPMENT_EVENTS,
    default: null,
    index: true,
  })
  developmentEvent: DevelopmentEvent | null;

  @Prop({ type: Date, default: null, index: true })
  readAt: Date | null;

  /**
   * inbox = 只建铃铛、不系统推送（补投不得捞起）；
   * pending/sending/failed 才进入 send_push。
   */
  @Prop({
    type: String,
    enum: NOTIFICATION_DELIVERY_STATUSES,
    default: 'pending',
    index: true,
  })
  deliveryStatus: NotificationDeliveryStatus;

  @Prop({ type: Number, default: 0, min: 0 })
  attempts: number;

  @Prop({ type: Date, default: null })
  sendingAt: Date | null;

  @Prop({ default: '', trim: true, maxlength: 500 })
  lastError: string;

  /**
   * 邮件通道：idle=未请求；pending/sending/delivered/failed/skipped
   * 与系统推送 deliveryStatus 独立。
   */
  @Prop({
    type: String,
    enum: ['idle', 'pending', 'sending', 'delivered', 'failed', 'skipped'],
    default: 'idle',
    index: true,
  })
  emailDeliveryStatus: string;

  @Prop({ type: Number, default: 0, min: 0 })
  emailAttempts: number;

  @Prop({ default: '', trim: true, maxlength: 500 })
  lastEmailError: string;
}

export const NotificationSchema = SchemaFactory.createForClass(Notification);
NotificationSchema.index({ dedupeKey: 1 }, { unique: true });
NotificationSchema.index({ userId: 1, createdAt: -1 });
NotificationSchema.index({ deliveryStatus: 1, sendingAt: 1, attempts: 1 });
