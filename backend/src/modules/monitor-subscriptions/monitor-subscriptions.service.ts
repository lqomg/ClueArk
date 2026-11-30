import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Monitor, MonitorDocument } from '../monitors/schemas/monitor.schema';
import { LoggerService } from '../logger';
import {
  MonitorSubscription,
  MonitorSubscriptionDocument,
} from './schemas/monitor-subscription.schema';

export type SubscriptionRow = {
  monitorId: string;
  userId: string;
  createdAt: Date;
  muted: boolean;
  pushOnDevelopmentUpdate: boolean;
  emailOnDevelopmentUpdate: boolean;
};

@Injectable()
export class MonitorSubscriptionsService {
  private readonly logger: LoggerService;

  constructor(
    @InjectModel(MonitorSubscription.name)
    private readonly subModel: Model<MonitorSubscriptionDocument>,
    @InjectModel(Monitor.name)
    private readonly monitorModel: Model<MonitorDocument>,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(MonitorSubscriptionsService.name);
  }

  private toRow(doc: {
    monitorId: Types.ObjectId | string;
    userId: Types.ObjectId | string;
    createdAt?: Date;
    muted?: boolean;
    pushOnDevelopmentUpdate?: boolean;
    emailOnDevelopmentUpdate?: boolean;
  }): SubscriptionRow {
    return {
      monitorId: String(doc.monitorId),
      userId: String(doc.userId),
      createdAt: doc.createdAt instanceof Date ? doc.createdAt : new Date(doc.createdAt ?? Date.now()),
      muted: Boolean(doc.muted),
      pushOnDevelopmentUpdate: Boolean(doc.pushOnDevelopmentUpdate),
      emailOnDevelopmentUpdate: Boolean(doc.emailOnDevelopmentUpdate),
    };
  }

  async isSubscribed(monitorId: string, userId: string): Promise<boolean> {
    if (!Types.ObjectId.isValid(monitorId) || !Types.ObjectId.isValid(userId)) return false;
    const exists = await this.subModel
      .exists({
        monitorId: new Types.ObjectId(monitorId),
        userId: new Types.ObjectId(userId),
      })
      .exec();
    return !!exists;
  }

  async getSubscription(monitorId: string, userId: string): Promise<SubscriptionRow | null> {
    if (!Types.ObjectId.isValid(monitorId) || !Types.ObjectId.isValid(userId)) return null;
    const row = await this.subModel
      .findOne({
        monitorId: new Types.ObjectId(monitorId),
        userId: new Types.ObjectId(userId),
      })
      .lean()
      .exec();
    return row ? this.toRow(row) : null;
  }

  /**
   * Fan-out/evaluation reads DB directly; no in-process cache.
   * API and worker are separate processes; memory cache cannot invalidate cross-process and may push after unsubscribe.
   */
  async listByMonitor(monitorId: string): Promise<SubscriptionRow[]> {
    if (!Types.ObjectId.isValid(monitorId)) return [];
    const rows = await this.subModel
      .find({ monitorId: new Types.ObjectId(monitorId) })
      .select({
        monitorId: 1,
        userId: 1,
        createdAt: 1,
        muted: 1,
        pushOnDevelopmentUpdate: 1,
        emailOnDevelopmentUpdate: 1,
      })
      .lean()
      .exec();
    return rows.map((r) => this.toRow(r));
  }

  async listByUser(userId: string): Promise<SubscriptionRow[]> {
    if (!Types.ObjectId.isValid(userId)) return [];
    const rows = await this.subModel
      .find({ userId: new Types.ObjectId(userId) })
      .select({
        monitorId: 1,
        userId: 1,
        createdAt: 1,
        muted: 1,
        pushOnDevelopmentUpdate: 1,
        emailOnDevelopmentUpdate: 1,
      })
      .lean()
      .exec();
    return rows.map((r) => this.toRow(r));
  }

  async listMonitorIdsByUser(userId: string): Promise<string[]> {
    if (!Types.ObjectId.isValid(userId)) return [];
    const rows = await this.subModel
      .find({ userId: new Types.ObjectId(userId) })
      .select({ monitorId: 1, _id: 0 })
      .lean()
      .exec();
    return rows.map((r) => String(r.monitorId));
  }

  async subscribe(monitorId: string, userId: string): Promise<SubscriptionRow> {
    if (!Types.ObjectId.isValid(monitorId) || !Types.ObjectId.isValid(userId)) {
      throw new NotFoundException('monitor_not_found');
    }
    const monitor = await this.monitorModel
      .findOne({
        _id: new Types.ObjectId(monitorId),
        isOfficial: true,
        deletedAt: null,
      })
      .select({ _id: 1, pausedAt: 1, createStatus: 1 })
      .lean()
      .exec();
    if (!monitor) throw new NotFoundException('monitor_not_found');
    if (monitor.pausedAt != null) {
      throw new BadRequestException('monitor_paused');
    }
    if (String(monitor.createStatus ?? '') !== 'ready') {
      throw new BadRequestException('monitor_not_ready');
    }

    const now = new Date();
    const mid = new Types.ObjectId(monitorId);
    const uid = new Types.ObjectId(userId);
    await this.subModel
      .updateOne(
        { monitorId: mid, userId: uid },
        {
          $set: { muted: false },
          $setOnInsert: {
            monitorId: mid,
            userId: uid,
            createdAt: now,
          },
        },
        { upsert: true },
      )
      .exec();

    const row = await this.subModel.findOne({ monitorId: mid, userId: uid }).lean().exec();
    if (!row) {
      this.logger.warn(`event=subscribe_row_missing monitorId=${monitorId} userId=${userId}`);
      return {
        monitorId,
        userId,
        createdAt: now,
        muted: false,
        pushOnDevelopmentUpdate: false,
        emailOnDevelopmentUpdate: false,
      };
    }
    return this.toRow(row);
  }

  async unsubscribe(monitorId: string, userId: string): Promise<void> {
    if (!Types.ObjectId.isValid(monitorId) || !Types.ObjectId.isValid(userId)) {
      throw new NotFoundException('subscription_not_found');
    }
    const res = await this.subModel
      .deleteOne({
        monitorId: new Types.ObjectId(monitorId),
        userId: new Types.ObjectId(userId),
      })
      .exec();
    if (res.deletedCount === 0) {
      throw new NotFoundException('subscription_not_found');
    }
  }

  async setMuted(monitorId: string, userId: string, muted: boolean): Promise<SubscriptionRow> {
    return this.patchPreferences(monitorId, userId, { muted });
  }

  async patchPreferences(
    monitorId: string,
    userId: string,
    patch: {
      muted?: boolean;
      pushOnDevelopmentUpdate?: boolean;
      emailOnDevelopmentUpdate?: boolean;
    },
  ): Promise<SubscriptionRow> {
    if (!Types.ObjectId.isValid(monitorId) || !Types.ObjectId.isValid(userId)) {
      throw new NotFoundException('subscription_not_found');
    }
    const $set: {
      muted?: boolean;
      pushOnDevelopmentUpdate?: boolean;
      emailOnDevelopmentUpdate?: boolean;
    } = {};
    if (patch.muted !== undefined) $set.muted = Boolean(patch.muted);
    if (patch.pushOnDevelopmentUpdate !== undefined) {
      $set.pushOnDevelopmentUpdate = Boolean(patch.pushOnDevelopmentUpdate);
    }
    if (patch.emailOnDevelopmentUpdate !== undefined) {
      $set.emailOnDevelopmentUpdate = Boolean(patch.emailOnDevelopmentUpdate);
    }
    if (Object.keys($set).length === 0) {
      throw new BadRequestException('subscription_patch_empty');
    }
    const updated = await this.subModel
      .findOneAndUpdate(
        {
          monitorId: new Types.ObjectId(monitorId),
          userId: new Types.ObjectId(userId),
        },
        { $set },
        { new: true },
      )
      .lean()
      .exec();
    if (!updated) throw new NotFoundException('subscription_not_found');
    return this.toRow(updated);
  }

  async deleteAllForUser(userId: string): Promise<number> {
    if (!Types.ObjectId.isValid(userId)) return 0;
    const res = await this.subModel
      .deleteMany({ userId: new Types.ObjectId(userId) })
      .exec();
    return res.deletedCount ?? 0;
  }

  /** Clear all subscriptions when unofficial or soft-deleting official monitor */
  async deleteAllForMonitor(monitorId: string): Promise<number> {
    if (!Types.ObjectId.isValid(monitorId)) return 0;
    const res = await this.subModel
      .deleteMany({ monitorId: new Types.ObjectId(monitorId) })
      .exec();
    return res.deletedCount ?? 0;
  }

  async countByMonitorIds(monitorIds: string[]): Promise<Map<string, number>> {
    const out = new Map<string, number>();
    const oids = monitorIds
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));
    if (!oids.length) return out;
    const rows = await this.subModel
      .aggregate<{ _id: Types.ObjectId; n: number }>([
        { $match: { monitorId: { $in: oids } } },
        { $group: { _id: '$monitorId', n: { $sum: 1 } } },
      ])
      .exec();
    for (const r of rows) {
      out.set(String(r._id), r.n);
    }
    return out;
  }
}
