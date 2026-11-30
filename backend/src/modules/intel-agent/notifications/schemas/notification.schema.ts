import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type NotificationDocument = HydratedDocument<Notification>;

export const NOTIFICATION_KINDS = ['alert'] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/** Development inbox: new card vs old-card copy update (default created). */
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

  /** Usually monitor title */
  @Prop({ required: true, trim: true, maxlength: 300 })
  title: string;

  /** Truncated evidence quote (push body) */
  @Prop({ default: '', trim: true, maxlength: 2000 })
  body: string;

  /**
   * Prefer trigger item http(s) article URL; fallback in-app path when no external link (clients: not "article").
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
   * alert kind: created=new development card; updated=old card copy first in inbox or refresh.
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
   * inbox = inbox row only, no system push (retries must not pick up);
   * pending/sending/failed enter send_push.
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
   * Email channel: idle=not requested; pending/sending/delivered/failed/skipped
   * Independent of system push deliveryStatus.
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
