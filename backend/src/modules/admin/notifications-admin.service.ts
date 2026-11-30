import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
import {
  Notification,
  NotificationDocument,
} from '../intel-agent/notifications/schemas/notification.schema';
import type { ListAdminAlertNotificationsQueryDto } from './dto/list-admin-alert-notifications.query.dto';

function resolveWindowHours(hours?: number): number {
  const h = hours ?? 168;
  return Number.isFinite(h) && h > 0 && h <= 168 ? h : 168;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

@Injectable()
export class NotificationsAdminService {
  constructor(
    @InjectModel(Notification.name)
    private readonly notificationModel: Model<NotificationDocument>,
  ) {}

  async listAlerts(q: ListAdminAlertNotificationsQueryDto) {
    const windowHours = resolveWindowHours(q.hours);
    const since = new Date(Date.now() - windowHours * 3600000);
    const filter: FilterQuery<NotificationDocument> = {
      notificationKind: 'alert',
      createdAt: { $gte: since },
    };

    if (q.monitorId && Types.ObjectId.isValid(q.monitorId)) {
      filter.monitorId = new Types.ObjectId(q.monitorId);
    }
    if (q.userId && Types.ObjectId.isValid(q.userId)) {
      filter.userId = new Types.ObjectId(q.userId);
    }
    if (q.read === 'read') {
      filter.readAt = { $ne: null };
    } else if (q.read === 'unread') {
      filter.readAt = null;
    }

    const keyword = q.q?.trim();
    if (keyword) {
      const rx = new RegExp(escapeRegex(keyword), 'i');
      filter.$or = [{ title: rx }, { body: rx }, { monitorTitle: rx }];
    }

    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 30;
    const skip = (page - 1) * pageSize;

    const [rows, total] = await Promise.all([
      this.notificationModel
        .find(filter)
        .select({
          monitorId: 1,
          monitorTitle: 1,
          userId: 1,
          alertId: 1,
          title: 1,
          body: 1,
          readAt: 1,
          createdAt: 1,
        })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(pageSize)
        .lean()
        .exec(),
      this.notificationModel.countDocuments(filter).exec(),
    ]);

    return {
      windowHours,
      since: since.toISOString(),
      items: rows.map((n) => {
        const row = n as typeof n & {
          createdAt?: Date;
          alertId?: Types.ObjectId;
          title?: string;
          body?: string;
        };
        return {
          id: String(n._id),
          userId: String(n.userId),
          monitorId: String(n.monitorId),
          monitorTitle: String(n.monitorTitle ?? '').trim(),
          alertId: row.alertId ? String(row.alertId) : null,
          title: String(row.title ?? '').trim(),
          body: String(row.body ?? '').trim(),
          readAt: n.readAt ? new Date(n.readAt).toISOString() : null,
          createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : null,
        };
      }),
      total,
      page,
      pageSize,
    };
  }
}
