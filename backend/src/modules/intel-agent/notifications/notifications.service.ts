import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { I18nService } from 'nestjs-i18n';
import { Notification, NotificationDocument } from './schemas/notification.schema';
import {
  MonitorAlert,
  MonitorAlertDocument,
} from '../alert/schemas/monitor-alert.schema';
import { Source, SourceDocument } from '../../sources/schemas/source.schema';
import { FeedItem, FeedItemDocument } from '../../feed-items/schemas/feed-item.schema';
import { OBJECT_STORAGE, type ObjectStorage } from '../../object-storage/object-storage.types';
import { loadSourceAvatarUrlByIds } from '../../sources/source-avatar-lookup.util';
import { REDIS_CHANNEL_NOTIFICATION } from './notifications.constants';
import {
  toNotificationListItemDto,
  type NotificationAlertEnrichment,
  type NotificationListItemDto,
} from './notification-list.presenter';
import { isExternalHttpUrl } from './notification-link.util';
import { JobQueueAdapter } from '../../job-center/job-queue.adapter';
import { JobSchedulerService } from '../../job-center/job-scheduler.service';
import { JOB_SEND_PUSH_ATTEMPTS } from '../../job-center/job.constants';
import { LoggerService } from '../../logger';
import { UserPreferencesService } from '../../users/user-preferences.service';
import {
  INBOX_ONLY_DELIVERY_STATUS,
  PUSH_RETRYABLE_DELIVERY_STATUSES,
  PUSH_SENDING_LEASE_MS,
} from './notification-delivery.util';

export type ReplayRealtimeResult = {
  notificationId: string;
  userId: string;
  published: boolean;
  reason?: string;
};

export type CreateAlertNotificationParams = {
  userId: string;
  monitorId: string;
  alertId: string;
  dedupeKey: string;
  title: string;
  body: string;
  link: string;
  monitorTitle: string;
  feedItemId: string | null;
  clusterId: string | null;
  /** Default true: other callers push immediately; hot path passes explicitly */
  enqueuePush?: boolean;
  /** Default false: monitor email channel is opt-in */
  enqueueEmail?: boolean;
  /** New development / old card update; default created */
  developmentEvent?: 'created' | 'updated';
};

export type RefreshAlertNotificationParams = {
  userId: string;
  dedupeKey: string;
  title: string;
  body: string;
  enqueuePush?: boolean;
  enqueueEmail?: boolean;
};

@Injectable()
export class NotificationsService {
  private readonly logger: LoggerService;
  private readonly resolveAvatarUrl = (key: string | null): string | null =>
    key && this.storage.isEnabled() ? this.storage.publicUrl(key) : null;

  constructor(
    @InjectModel(Notification.name) private readonly notificationModel: Model<NotificationDocument>,
    @InjectModel(MonitorAlert.name) private readonly alertModel: Model<MonitorAlertDocument>,
    @InjectModel(Source.name) private readonly sourceModel: Model<SourceDocument>,
    @InjectModel(FeedItem.name) private readonly feedItemModel: Model<FeedItemDocument>,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    private readonly jobQueue: JobQueueAdapter,
    private readonly scheduler: JobSchedulerService,
    private readonly userPreferences: UserPreferencesService,
    private readonly i18n: I18nService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(NotificationsService.name);
  }

  private async enqueuePush(
    notificationId: string,
    userId: string,
    opts?: { uniqueSuffix?: string },
  ): Promise<void> {
    const dedupeKey = opts?.uniqueSuffix
      ? `push:${notificationId}:${opts.uniqueSuffix}`
      : `push:${notificationId}`;
    try {
      await this.scheduler.enqueue({
        type: 'send_push',
        payload: { userId, notificationId },
        trigger: 'pipeline',
        dedupeKey,
      });
    } catch (e) {
      const message = (e instanceof Error ? e.message : String(e)).slice(0, 500);
      await this.notificationModel
        .updateOne(
          { _id: new Types.ObjectId(notificationId) },
          { $set: { deliveryStatus: 'failed', lastError: message } },
        )
        .exec();
      this.logger.warn(
        `event=push_enqueue_failed notificationId=${notificationId} err=${message}`,
      );
      throw e;
    }
  }

  private async enqueueEmail(
    notificationId: string,
    userId: string,
    opts?: { uniqueSuffix?: string },
  ): Promise<void> {
    const dedupeKey = opts?.uniqueSuffix
      ? `email:${notificationId}:${opts.uniqueSuffix}`
      : `email:${notificationId}`;
    try {
      await this.notificationModel
        .updateOne(
          { _id: new Types.ObjectId(notificationId) },
          { $set: { emailDeliveryStatus: 'pending', lastEmailError: '' } },
        )
        .exec();
      await this.scheduler.enqueue({
        type: 'send_email',
        payload: { userId, notificationId },
        trigger: 'pipeline',
        dedupeKey,
      });
    } catch (e) {
      const message = (e instanceof Error ? e.message : String(e)).slice(0, 500);
      await this.notificationModel
        .updateOne(
          { _id: new Types.ObjectId(notificationId) },
          { $set: { emailDeliveryStatus: 'failed', lastEmailError: message } },
        )
        .exec();
      this.logger.warn(
        `event=email_enqueue_failed notificationId=${notificationId} err=${message}`,
      );
    }
  }

  /** When the user later enables "push development updates too", promote bell-only documents to pushable. */
  private async promoteInboxToPending(
    notificationId: string,
    deliveryStatus: string | undefined,
  ): Promise<void> {
    if (deliveryStatus !== INBOX_ONLY_DELIVERY_STATUS) return;
    await this.notificationModel
      .updateOne(
        { _id: new Types.ObjectId(notificationId), deliveryStatus: INBOX_ONLY_DELIVERY_STATUS },
        { $set: { deliveryStatus: 'pending', lastError: '' } },
      )
      .exec();
  }

  /**
   * Worker periodically retries push for deliveries not yet successful.
   * Job dedupe key remains JobSchedulerService's responsibility to avoid double enqueue with the normal create path.
   */
  async requeueRecoverablePushDeliveries(limit = 100): Promise<number> {
    const cap = Math.min(200, Math.max(1, Math.floor(limit)));
    const staleBefore = new Date(Date.now() - PUSH_SENDING_LEASE_MS);
    const rows = await this.notificationModel
      .find({
        attempts: { $lt: JOB_SEND_PUSH_ATTEMPTS },
        $or: [
          { deliveryStatus: { $in: [...PUSH_RETRYABLE_DELIVERY_STATUSES] } },
          { deliveryStatus: 'sending', sendingAt: { $lt: staleBefore } },
        ],
      })
      .select({ _id: 1, userId: 1, deliveryStatus: 1, sendingAt: 1 })
      .sort({ updatedAt: 1, _id: 1 })
      .limit(cap)
      .lean()
      .exec();
    let enqueued = 0;
    for (const row of rows) {
      const notificationId = String(row._id);
      const userId = String(row.userId);
      if (!Types.ObjectId.isValid(notificationId) || !Types.ObjectId.isValid(userId)) continue;
      if (row.deliveryStatus === 'sending') {
        const sendingAt = row.sendingAt ? new Date(row.sendingAt) : null;
        if (!sendingAt || Number.isNaN(sendingAt.getTime())) continue;
        const reclaimed = await this.notificationModel
          .updateOne(
            {
              _id: row._id,
              deliveryStatus: 'sending',
              sendingAt,
            },
            {
              $set: {
                deliveryStatus: 'failed',
                sendingAt: null,
                lastError: 'push_sending_lease_expired',
              },
            },
          )
          .exec();
        if ((reclaimed.modifiedCount ?? 0) === 0) continue;
      }
      try {
        const result = await this.scheduler.enqueue({
          type: 'send_push',
          payload: { userId, notificationId },
          trigger: 'cron',
          dedupeKey: `push:${notificationId}`,
        });
        if (!result.skipped) enqueued += 1;
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        this.logger.warn(
          `event=push_requeue_failed notificationId=${notificationId} err=${message}`,
        );
      }
    }
    return enqueued;
  }

  /** Legacy notification links are often in-site paths; read path backfills external links by feedItemId (no DB write — avoids hot-path write amplification) */
  private async resolveExternalLinks(
    items: NotificationListItemDto[],
  ): Promise<NotificationListItemDto[]> {
    const needIds: Types.ObjectId[] = [];
    for (const item of items) {
      if (isExternalHttpUrl(item.link)) continue;
      if (!item.feedItemId || !Types.ObjectId.isValid(item.feedItemId)) continue;
      needIds.push(new Types.ObjectId(item.feedItemId));
    }
    if (!needIds.length) return items;

    const unique = Array.from(new Map(needIds.map((id) => [String(id), id])).values());
    const rows = await this.feedItemModel
      .find({ _id: { $in: unique } })
      .select({ link: 1 })
      .lean()
      .exec();
    const linkById = new Map<string, string>();
    for (const row of rows) {
      const link = typeof row.link === 'string' ? row.link.trim() : '';
      if (isExternalHttpUrl(link)) linkById.set(String(row._id), link.slice(0, 2048));
    }
    if (!linkById.size) return items;

    return items.map((item) => {
      if (isExternalHttpUrl(item.link) || !item.feedItemId) return item;
      const resolved = linkById.get(item.feedItemId);
      return resolved ? { ...item, link: resolved } : item;
    });
  }

  /** Batch-attach alert-side source / reason / avatar to avoid N+1 on lists */
  private async loadAlertEnrichment(
    alertIds: Types.ObjectId[],
  ): Promise<Map<string, NotificationAlertEnrichment>> {
    const map = new Map<string, NotificationAlertEnrichment>();
    const unique = Array.from(
      new Map(
        alertIds
          .filter((id) => id && Types.ObjectId.isValid(String(id)))
          .map((id) => [String(id), id] as const),
      ).values(),
    );
    if (!unique.length) return map;

    const rows = await this.alertModel
      .find({ _id: { $in: unique } })
      .select({
        sourceDisplayName: 1,
        sourceId: 1,
        authorScreenName: 1,
        reasonCode: 1,
        urgencyScore: 1,
        urgencyVersion: 1,
        urgencyBreakdown: 1,
        developmentId: 1,
      })
      .lean()
      .exec();

    const avatarBySourceId = await loadSourceAvatarUrlByIds(
      this.sourceModel,
      this.resolveAvatarUrl,
      rows.map((r) => String(r.sourceId ?? '')),
    );

    for (const row of rows) {
      const sourceId = row.sourceId ? String(row.sourceId) : null;
      map.set(String(row._id), {
        sourceDisplayName: String(row.sourceDisplayName ?? '').trim(),
        sourceId,
        sourceAvatarUrl: sourceId ? (avatarBySourceId.get(sourceId) ?? null) : null,
        authorScreenName: String(row.authorScreenName ?? '').trim(),
        reasonCode: row.reasonCode ?? null,
        urgencyScore:
          typeof row.urgencyScore === 'number' && Number.isFinite(row.urgencyScore)
            ? row.urgencyScore
            : null,
        urgencyVersion:
          typeof row.urgencyVersion === 'string' && row.urgencyVersion.trim()
            ? row.urgencyVersion.trim()
            : null,
        urgencyBreakdown: row.urgencyBreakdown ?? null,
        developmentId: row.developmentId ? String(row.developmentId) : null,
      });
    }
    return map;
  }

  async createFromAlert(
    params: CreateAlertNotificationParams,
  ): Promise<NotificationDocument | null> {
    const alertId = params.alertId?.trim();
    if (!alertId || !Types.ObjectId.isValid(alertId)) {
      this.logger.warn(
        `event=notification_skip reason=invalid_alertId monitorId=${params.monitorId}`,
      );
      return null;
    }

    const wantPush = params.enqueuePush !== false;
    const wantEmail = params.enqueueEmail === true;
    const dedupeKey = params.dedupeKey.slice(0, 160);
    const existing = await this.notificationModel.findOne({ dedupeKey }).lean().exec();
    if (existing) {
      if (
        wantPush &&
        existing.deliveryStatus !== 'delivered' &&
        existing.deliveryStatus !== 'partial'
      ) {
        await this.promoteInboxToPending(String(existing._id), existing.deliveryStatus);
        await this.enqueuePush(String(existing._id), params.userId);
      }
      if (wantEmail) {
        await this.enqueueEmail(String(existing._id), params.userId);
      }
      this.logger.debug(
        `event=notification_skip reason=duplicate_alert monitorId=${params.monitorId} dedupeKey=${dedupeKey}`,
      );
      return null;
    }

    try {
      const doc = await this.notificationModel.create({
        userId: new Types.ObjectId(params.userId),
        monitorId: new Types.ObjectId(params.monitorId),
        alertId: new Types.ObjectId(alertId),
        dedupeKey,
        feedItemId:
          params.feedItemId && Types.ObjectId.isValid(params.feedItemId)
            ? new Types.ObjectId(params.feedItemId)
            : null,
        clusterId:
          params.clusterId && Types.ObjectId.isValid(params.clusterId)
            ? new Types.ObjectId(params.clusterId)
            : null,
        title: params.title.slice(0, 300),
        body: params.body.slice(0, 2000),
        link: params.link.slice(0, 2048),
        monitorTitle: params.monitorTitle.slice(0, 200),
        notificationKind: 'alert',
        developmentEvent: params.developmentEvent === 'updated' ? 'updated' : 'created',
        readAt: null,
        deliveryStatus: wantPush ? 'pending' : INBOX_ONLY_DELIVERY_STATUS,
        attempts: 0,
        lastError: '',
        emailDeliveryStatus: wantEmail ? 'pending' : 'idle',
        emailAttempts: 0,
        lastEmailError: '',
      });
      const notificationId = String(doc._id);
      this.logger.debug(
        `event=notification_created notificationId=${notificationId} alertId=${alertId} monitorId=${params.monitorId} push=${wantPush} email=${wantEmail} developmentEvent=${params.developmentEvent === 'updated' ? 'updated' : 'created'}`,
      );
      await this.publishEvent(notificationId, params.userId);
      if (wantPush) {
        await this.enqueuePush(notificationId, params.userId);
      }
      if (wantEmail) {
        await this.enqueueEmail(notificationId, params.userId);
      }
      return doc;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.includes('duplicate key')) {
        this.logger.debug(
          `event=notification_skip reason=duplicate_key monitorId=${params.monitorId} dedupeKey=${dedupeKey}`,
        );
        return null;
      }
      throw e;
    }
  }

  /**
   * Existing bell: refresh title/summary and re-enqueue push (no second row).
   * For "push when development updates too" when Alert is already notified.
   */
  async refreshFromAlertAndPush(
    params: RefreshAlertNotificationParams,
  ): Promise<boolean> {
    const dedupeKey = params.dedupeKey.slice(0, 160);
    const existing = await this.notificationModel.findOne({ dedupeKey }).exec();
    if (!existing) {
      this.logger.debug(
        `event=notification_refresh_skip reason=missing dedupeKey=${dedupeKey}`,
      );
      return false;
    }
    const wantPush = params.enqueuePush !== false;
    const wantEmail = params.enqueueEmail === true;
    existing.title = params.title.slice(0, 300);
    existing.body = params.body.slice(0, 2000);
    if (wantPush && existing.deliveryStatus === INBOX_ONLY_DELIVERY_STATUS) {
      existing.deliveryStatus = 'pending';
      existing.lastError = '';
    }
    await existing.save();
    const notificationId = String(existing._id);
    await this.publishEvent(notificationId, params.userId);
    if (wantPush) {
      await this.enqueuePush(notificationId, params.userId, {
        uniqueSuffix: `upd:${Date.now()}`,
      });
    }
    if (wantEmail) {
      await this.enqueueEmail(notificationId, params.userId, {
        uniqueSuffix: `upd:${Date.now()}`,
      });
    }
    this.logger.debug(
      `event=notification_refreshed_push notificationId=${notificationId} dedupeKey=${dedupeKey} push=${wantPush} email=${wantEmail}`,
    );
    return true;
  }

  async replayRealtimeDelivery(notificationId: string): Promise<ReplayRealtimeResult> {
    if (!Types.ObjectId.isValid(notificationId)) {
      throw new NotFoundException(this.i18n.t('error.notification_not_found'));
    }
    const notif = await this.notificationModel
      .findById(notificationId)
      .select('userId')
      .lean()
      .exec();
    if (!notif) {
      throw new NotFoundException(this.i18n.t('error.notification_not_found'));
    }
    const userId = String(notif.userId);
    const published = await this.publishEvent(notificationId, userId, true);
    const result: ReplayRealtimeResult = { notificationId, userId, published };
    if (!published) {
      result.reason = 'no_redis_connection';
    } else {
      this.logger.log(
        `event=notification_realtime_replayed notificationId=${notificationId} userId=${userId}`,
      );
    }
    return result;
  }

  private async publishEvent(
    notificationId: string,
    userId: string,
    replayed = false,
  ): Promise<boolean> {
    const conn = this.jobQueue.getConnection();
    if (!conn) {
      this.logger.debug(
        `event=notification_pub_skip notificationId=${notificationId} reason=no_redis_connection`,
      );
      return false;
    }
    try {
      await conn.publish(
        REDIS_CHANNEL_NOTIFICATION,
        JSON.stringify({ notificationId, userId, replayed }),
      );
      this.logger.debug(
        `event=notification_published notificationId=${notificationId} userId=${userId}`,
      );
      return true;
    } catch (e) {
      this.logger.warn(
        `event=notification_pub_failed notificationId=${notificationId} err=${e instanceof Error ? e.message : String(e)}`,
      );
      return false;
    }
  }

  async getForUser(userId: string, notificationId: string) {
    if (!Types.ObjectId.isValid(notificationId)) {
      throw new NotFoundException(this.i18n.t('error.notification_not_found'));
    }
    const uid = new Types.ObjectId(userId);
    const nid = new Types.ObjectId(notificationId);
    const doc = await this.notificationModel.findOne({ _id: nid, userId: uid }).lean().exec();
    if (!doc) {
      throw new NotFoundException(this.i18n.t('error.notification_not_found'));
    }
    const viewerLocale = await this.userPreferences.getLocaleOrDefault(userId);
    const alertLabel = this.i18n.t('notification.alert.alertLabel', {
      lang: viewerLocale,
      defaultValue: this.i18n.t('notification.alert.alertLabel', { lang: 'en' }),
    });
    const enrichMap = doc.alertId
      ? await this.loadAlertEnrichment([doc.alertId as Types.ObjectId])
      : new Map<string, NotificationAlertEnrichment>();
    const enrich = doc.alertId ? enrichMap.get(String(doc.alertId)) : undefined;
    const [item] = await this.resolveExternalLinks([
      toNotificationListItemDto(doc, alertLabel, enrich),
    ]);
    return item;
  }

  async countUnread(userId: string): Promise<number> {
    const uid = new Types.ObjectId(userId);
    return this.notificationModel.countDocuments({ userId: uid, readAt: null }).exec();
  }

  async listForUser(userId: string, page: number, pageSize: number, unreadOnly = false) {
    const uid = new Types.ObjectId(userId);
    const viewerLocale = await this.userPreferences.getLocaleOrDefault(userId);
    const skip = (page - 1) * pageSize;
    const filter: Record<string, unknown> = { userId: uid };
    if (unreadOnly) filter.readAt = null;
    const [items, total] = await Promise.all([
      this.notificationModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(pageSize)
        .lean()
        .exec(),
      this.notificationModel.countDocuments(filter).exec(),
    ]);

    const alertLabel = this.i18n.t('notification.alert.alertLabel', {
      lang: viewerLocale,
      defaultValue: this.i18n.t('notification.alert.alertLabel', { lang: 'en' }),
    });

    const enrichMap = await this.loadAlertEnrichment(
      items.map((n) => n.alertId as Types.ObjectId).filter(Boolean),
    );

    const dtoItems = await this.resolveExternalLinks(
      items.map((n) =>
        toNotificationListItemDto(
          n,
          alertLabel,
          n.alertId ? enrichMap.get(String(n.alertId)) : undefined,
        ),
      ),
    );

    return {
      items: dtoItems,
      total,
      page,
      pageSize,
    };
  }

  async markRead(userId: string, notificationId: string): Promise<boolean> {
    if (!Types.ObjectId.isValid(notificationId)) return false;
    const uid = new Types.ObjectId(userId);
    const nid = new Types.ObjectId(notificationId);
    const res = await this.notificationModel
      .updateOne({ _id: nid, userId: uid }, { $set: { readAt: new Date() } })
      .exec();
    return res.modifiedCount > 0 || res.matchedCount > 0;
  }

  async markAllRead(userId: string): Promise<number> {
    const uid = new Types.ObjectId(userId);
    const res = await this.notificationModel
      .updateMany({ userId: uid, readAt: null }, { $set: { readAt: new Date() } })
      .exec();
    return res.modifiedCount;
  }

  async deleteForUser(userId: string, notificationId: string): Promise<{ ok: true }> {
    if (!Types.ObjectId.isValid(notificationId)) {
      throw new NotFoundException(this.i18n.t('error.notification_not_found'));
    }
    const res = await this.notificationModel
      .deleteOne({
        _id: new Types.ObjectId(notificationId),
        userId: new Types.ObjectId(userId),
      })
      .exec();
    if (res.deletedCount === 0) {
      throw new NotFoundException(this.i18n.t('error.notification_not_found'));
    }
    this.logger.debug(
      `event=notification_deleted notificationId=${notificationId} userId=${userId}`,
    );
    return { ok: true };
  }

  /** Cascade-clean related notifications on monitor soft delete */
  async deleteByMonitorId(monitorId: string): Promise<number> {
    if (!Types.ObjectId.isValid(monitorId)) return 0;
    const res = await this.notificationModel
      .deleteMany({ monitorId: new Types.ObjectId(monitorId) })
      .exec();
    const deleted = res.deletedCount ?? 0;
    if (deleted > 0) {
      this.logger.log(
        `event=notifications_deleted_by_monitor monitorId=${monitorId} deleted=${deleted}`,
      );
    }
    return deleted;
  }
}
