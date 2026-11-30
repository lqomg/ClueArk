import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  MonitorReadCursor,
  MonitorReadCursorDocument,
} from './schemas/monitor-read-cursor.schema';

@Injectable()
export class MonitorReadCursorService {
  constructor(
    @InjectModel(MonitorReadCursor.name)
    private readonly cursorModel: Model<MonitorReadCursorDocument>,
  ) {}

  async getLastReadAt(userId: string, monitorId: string): Promise<Date | null> {
    if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(monitorId)) return null;
    const row = await this.cursorModel
      .findOne({
        userId: new Types.ObjectId(userId),
        monitorId: new Types.ObjectId(monitorId),
      })
      .select({ lastReadAt: 1 })
      .lean()
      .exec();
    return row?.lastReadAt instanceof Date ? row.lastReadAt : null;
  }

  async getCursorsForUser(
    userId: string,
    monitorIds: string[],
  ): Promise<Map<string, { lastReadAt: Date; lastHomeVisitAt: Date | null; lastReportSeenAt: Date | null }>> {
    const out = new Map<string, { lastReadAt: Date; lastHomeVisitAt: Date | null; lastReportSeenAt: Date | null }>();
    if (!Types.ObjectId.isValid(userId) || !monitorIds.length) return out;
    const oids = monitorIds
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));
    if (!oids.length) return out;
    const rows = await this.cursorModel
      .find({
        userId: new Types.ObjectId(userId),
        monitorId: { $in: oids },
      })
      .select({ monitorId: 1, lastReadAt: 1, lastHomeVisitAt: 1, lastReportSeenAt: 1 })
      .lean()
      .exec();
    for (const row of rows) {
      out.set(String(row.monitorId), {
        lastReadAt: row.lastReadAt,
        lastHomeVisitAt: row.lastHomeVisitAt ?? null,
        lastReportSeenAt: row.lastReportSeenAt ?? null,
      });
    }
    return out;
  }

  async markTopicRead(userId: string, monitorId: string, at = new Date()): Promise<void> {
    if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(monitorId)) return;
    await this.cursorModel
      .updateOne(
        {
          userId: new Types.ObjectId(userId),
          monitorId: new Types.ObjectId(monitorId),
        },
        {
          $set: { lastReadAt: at, lastReportSeenAt: at },
          $setOnInsert: {
            userId: new Types.ObjectId(userId),
            monitorId: new Types.ObjectId(monitorId),
            lastHomeVisitAt: null,
          },
        },
        { upsert: true },
      )
      .exec();
  }

  /** Home patrol: update lastHomeVisitAt for all readable monitors (do not bump lastReadAt) */
  async markHomeVisit(userId: string, monitorIds: string[], at = new Date()): Promise<void> {
    if (!Types.ObjectId.isValid(userId) || !monitorIds.length) return;
    const ops = monitorIds
      .filter((id) => Types.ObjectId.isValid(id))
      .map((monitorId) => ({
        updateOne: {
          filter: {
            userId: new Types.ObjectId(userId),
            monitorId: new Types.ObjectId(monitorId),
          },
          update: {
            $set: { lastHomeVisitAt: at },
            $setOnInsert: {
              userId: new Types.ObjectId(userId),
              monitorId: new Types.ObjectId(monitorId),
              lastReadAt: at,
            },
          },
          upsert: true,
        },
      }));
    if (!ops.length) return;
    await this.cursorModel.bulkWrite(ops, { ordered: false });
  }
}
