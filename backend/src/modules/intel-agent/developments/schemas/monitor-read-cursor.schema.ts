import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

@Schema({ timestamps: true, collection: 'monitor_read_cursors' })
export class MonitorReadCursor {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Monitor', required: true, index: true })
  monitorId: Types.ObjectId;

  /** When the user last finished reading the monitor development timeline (UTC) */
  @Prop({ type: Date, required: true })
  lastReadAt: Date;

  /** Home patrol time (cross-monitor); defaults to lastReadAt */
  @Prop({ type: Date, default: null })
  lastHomeVisitAt: Date | null;

  @Prop({ type: Date, default: null })
  lastReportSeenAt: Date | null;
}

export type MonitorReadCursorDocument = HydratedDocument<MonitorReadCursor>;
export const MonitorReadCursorSchema = SchemaFactory.createForClass(MonitorReadCursor);
MonitorReadCursorSchema.index({ userId: 1, monitorId: 1 }, { unique: true });
