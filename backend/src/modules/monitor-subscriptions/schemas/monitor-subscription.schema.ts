import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type MonitorSubscriptionDocument = MonitorSubscription & Document;

@Schema({ collection: 'monitor_subscriptions', timestamps: false })
export class MonitorSubscription {
  @Prop({ type: Types.ObjectId, ref: 'Monitor', required: true, index: true })
  monitorId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ type: Date, required: true, default: () => new Date() })
  createdAt: Date;

  @Prop({ type: Boolean, default: false })
  muted: boolean;

  /** 旧卡改写时是否系统推送；缺省 false */
  @Prop({ type: Boolean, default: false })
  pushOnDevelopmentUpdate: boolean;

  /** 是否发即时邮件提醒（Pro + 已绑邮箱）；缺省 false */
  @Prop({ type: Boolean, default: false })
  emailOnDevelopmentUpdate: boolean;
}

export const MonitorSubscriptionSchema = SchemaFactory.createForClass(MonitorSubscription);

MonitorSubscriptionSchema.index({ monitorId: 1, userId: 1 }, { unique: true });
MonitorSubscriptionSchema.index({ userId: 1, createdAt: -1 });
