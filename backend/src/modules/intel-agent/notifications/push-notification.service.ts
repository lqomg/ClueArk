import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { I18nService } from 'nestjs-i18n';
import * as admin from 'firebase-admin';
import * as fs from 'fs';
import pLimit from 'p-limit';
import { Notification, NotificationDocument } from './schemas/notification.schema';
import { User, UserDocument } from '../../users/schemas/user.schema';
import { DevicesService, type PushTarget } from '../../devices/devices.service';
import { ApnsPushService } from './apns-push.service';
import { LoggerService } from '../../logger';
import { normalizeLocale, type SupportedLocale } from '../../../common/utils/locale.utils';
import {
  INBOX_ONLY_DELIVERY_STATUS,
  isPermanentPushTokenError,
  isTransientPushError,
  PUSH_RETRYABLE_DELIVERY_STATUSES,
  PUSH_SENDING_LEASE_MS,
  resolvePushDeliveryStatus,
} from './notification-delivery.util';

export type SendPushPayload = {
  userId: string;
  notificationId: string;
};

type PushSendResult = {
  sent: boolean;
  channel: 'fcm' | 'apns';
  deviceId?: Types.ObjectId;
  error?: string;
  transient?: boolean;
};

@Injectable()
export class PushNotificationService {
  private readonly logger: LoggerService;
  private fcmReady = false;
  /** Concurrency cap for multi-device send per user to avoid pressure spikes from abnormal users */
  private readonly sendConcurrency = 5;

  constructor(
    @InjectModel(Notification.name) private readonly notificationModel: Model<NotificationDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    private readonly devicesService: DevicesService,
    private readonly apnsPush: ApnsPushService,
    private readonly config: ConfigService,
    private readonly i18n: I18nService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(PushNotificationService.name);
    this.initFcm();
  }

  private initFcm(): void {
    if (admin.apps.length > 0) {
      this.fcmReady = true;
      return;
    }
    const credPath = this.config.get<string>('FIREBASE_ADMIN_SDK')?.trim();
    if (!credPath) {
      this.logger.warn('FCM 未配置（FIREBASE_ADMIN_SDK 未设置），Android FCM 推送将跳过');
      return;
    }
    try {
      const raw = fs.readFileSync(credPath, 'utf8');
      const serviceAccount = JSON.parse(raw) as admin.ServiceAccount & {
        project_id?: string;
      };
      const projectId = serviceAccount.projectId || serviceAccount.project_id;
      if (!projectId) {
        this.logger.error(`FCM 凭证文件缺少 project_id：${credPath}`);
        return;
      }
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        projectId,
      });
      this.fcmReady = true;
      this.logger.log(`FCM Admin SDK 已初始化 (project=${projectId})`);
    } catch (e) {
      this.logger.warn(
        `FCM 初始化失败: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  async sendAlertPush(payload: SendPushPayload): Promise<Record<string, unknown>> {
    const { userId, notificationId } = payload;
    if (!Types.ObjectId.isValid(notificationId)) {
      return { skipped: true, reason: 'invalid_notification_id' };
    }

    const user = await this.userModel.findById(userId).select('locale').lean().exec();
    if (!user) {
      return { skipped: true, reason: 'user_not_found' };
    }

    let notif = await this.notificationModel.findById(notificationId).lean().exec();
    if (!notif) {
      return { skipped: true, reason: 'notification_not_found' };
    }

    if (notif.deliveryStatus === 'delivered' || notif.deliveryStatus === 'partial') {
      return { skipped: true, reason: 'already_delivered' };
    }
    if (notif.deliveryStatus === INBOX_ONLY_DELIVERY_STATUS) {
      return { skipped: true, reason: 'inbox_only' };
    }
    const sendingAt = new Date();
    const staleBefore = new Date(sendingAt.getTime() - PUSH_SENDING_LEASE_MS);
    const claimed = await this.notificationModel
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(notificationId),
          $or: [
            { deliveryStatus: { $in: [...PUSH_RETRYABLE_DELIVERY_STATUSES] } },
            { deliveryStatus: 'sending', sendingAt: { $lt: staleBefore } },
          ],
        },
        {
          $set: { deliveryStatus: 'sending', sendingAt, lastError: '' },
          $inc: { attempts: 1 },
        },
        { new: true },
      )
      .lean()
      .exec();
    if (!claimed) {
      return { skipped: true, reason: 'delivery_in_flight' };
    }
    notif = claimed;

    try {
      const allTargets = await this.devicesService.findPushTargets(userId);
    const fcmTargets = allTargets.filter((t) => t.channel === 'fcm' && t.token.length > 0);
    const apnsTargets = allTargets.filter((t) => t.channel === 'apns' && t.token.length > 0);

    if (fcmTargets.length === 0 && apnsTargets.length === 0) {
      const diagnosis = await this.devicesService.diagnosePushReadiness(userId);
      const failReason =
        diagnosis.reason === 'ok' ? 'no_push_device' : diagnosis.reason;
      this.logger.warn(
        `event=push_no_target notificationId=${notificationId} userId=${userId} reason=${failReason} total=${diagnosis.total} muted=${diagnosis.muted} tokenInvalid=${diagnosis.tokenInvalid}`,
      );
      await this.notificationModel
        .updateOne(
          {
            _id: new Types.ObjectId(notificationId),
            deliveryStatus: 'sending',
            sendingAt,
          },
          {
            $set: {
              deliveryStatus: 'failed',
              sendingAt: null,
              lastError: failReason,
            },
          },
        )
        .exec();
      return { skipped: true, reason: failReason, diagnosis };
    }
    if (fcmTargets.length > 0 && !this.fcmReady) {
      this.logger.warn(`event=push_fcm_unavailable notificationId=${notificationId} fcmTargets=${fcmTargets.length}`);
    }
    if (apnsTargets.length > 0 && !this.apnsPush.isReady) {
      this.logger.warn(`event=push_apns_unavailable notificationId=${notificationId} apnsTargets=${apnsTargets.length}`);
    }

    const locale = normalizeLocale(user.locale) as SupportedLocale;
    const monitorTitle = (notif.monitorTitle ?? '').trim() || 'ClueArk';
    const notifTitle = String((notif as { title?: string }).title ?? '').trim();
    const notifBody = String((notif as { body?: string }).body ?? '').trim();
    const i18nPrefix = 'notification.alert';

    const pushTitle = this.i18n.t(`${i18nPrefix}.pushTitle`, {
      lang: locale,
      args: { monitorTitle },
      defaultValue: this.i18n.t(`${i18nPrefix}.pushTitle`, {
        lang: 'en',
        args: { monitorTitle },
      }),
    });
    const pushBodyText = notifBody || notifTitle;
    const pushBody = this.i18n.t(`${i18nPrefix}.pushBody`, {
      lang: locale,
      args: { title: pushBodyText },
      defaultValue: this.i18n.t(`${i18nPrefix}.pushBody`, {
        lang: 'en',
        args: { title: pushBodyText },
      }),
    });

    const alertId = String((notif as { alertId?: Types.ObjectId }).alertId ?? '');
    const dataPayload = {
      notificationId: String(notif._id),
      monitorId: String(notif.monitorId),
      alertId,
      feedItemId: notif.feedItemId ? String(notif.feedItemId) : '',
    };

    const baseMessage: Omit<admin.messaging.Message, 'token' | 'tokens'> = {
      notification: { title: pushTitle, body: pushBody },
      data: dataPayload,
      android: {
        priority: 'high',
        notification: { channelId: 'demo_urgent' },
      },
      apns: {
        headers: {
          'apns-priority': '10',
        },
        payload: {
          aps: {
            sound: 'default',
            badge: 1,
          },
        },
      },
    };

    const limit = pLimit(this.sendConcurrency);
    const sendJobs: Array<Promise<PushSendResult>> = [];

    for (const t of fcmTargets) {
      if (!this.fcmReady) {
        sendJobs.push(
          Promise.resolve({
            sent: false,
            channel: 'fcm',
            deviceId: t._id,
            error: 'fcm_not_configured',
            transient: true,
          }),
        );
        continue;
      }
      sendJobs.push(limit(() => this.sendToOneFcm(t, baseMessage)));
    }
    for (const t of apnsTargets) {
      if (!this.apnsPush.isReady) {
        sendJobs.push(
          Promise.resolve({
            sent: false,
            channel: 'apns',
            deviceId: t._id,
            error: 'apns_not_configured',
            transient: true,
          }),
        );
        continue;
      }
      sendJobs.push(
        limit(async () => {
          const result = await this.apnsPush.sendToTarget(t, {
            title: pushTitle,
            body: pushBody,
            data: dataPayload,
          });
          return {
            ...result,
            channel: 'apns' as const,
            deviceId: t._id,
            transient: !result.sent && isTransientPushError(result.error),
          };
        }),
      );
    }

    const results = await Promise.all(sendJobs);
    const sent = results.filter((r) => r.sent).length;
    const failed = results.length - sent;
    const fcmSent = results.filter((r) => r.channel === 'fcm' && r.sent).length;
    const apnsSent = results.filter((r) => r.channel === 'apns' && r.sent).length;
    const error = results
      .filter((r) => !r.sent)
      .map((r) => r.error ?? 'push_failed')
      .join('; ')
      .slice(0, 500);

    if (failed > 0) {
      this.logger.warn(
        `event=push_partial_success notificationId=${notificationId} sent=${sent} failed=${failed} fcmSent=${fcmSent} apnsSent=${apnsSent} total=${results.length}`,
      );
    } else {
      this.logger.debug(
        `event=push_sent notificationId=${notificationId} devices=${sent} fcm=${fcmSent} apns=${apnsSent}`,
      );
    }

    if (sent > 0) {
      await this.notificationModel
        .updateOne(
          {
            _id: new Types.ObjectId(notificationId),
            deliveryStatus: 'sending',
            sendingAt,
          },
          {
            $set: {
              deliveryStatus: resolvePushDeliveryStatus(sent, failed),
              sendingAt: null,
              lastError: failed > 0 ? error : '',
            },
          },
        )
        .exec();
    } else {
      await this.notificationModel
        .updateOne(
          {
            _id: new Types.ObjectId(notificationId),
            deliveryStatus: 'sending',
            sendingAt,
          },
          {
            $set: {
              deliveryStatus: 'failed',
              sendingAt: null,
              lastError: error,
            },
          },
        )
        .exec();
      if (results.length > 0 && results.every((result) => result.transient === true)) {
        throw new Error(`push_transient_failure:${error}`);
      }
    }

      return {
        sent: sent > 0,
        sentCount: sent,
        failedCount: failed,
        fcmSentCount: fcmSent,
        apnsSentCount: apnsSent,
        total: results.length,
      };
    } catch (error) {
      const message = (error instanceof Error ? error.message : String(error)).slice(0, 500);
      await this.notificationModel
        .updateOne(
          {
            _id: new Types.ObjectId(notificationId),
            deliveryStatus: 'sending',
            sendingAt,
          },
          {
            $set: {
              deliveryStatus: 'failed',
              sendingAt: null,
              lastError: message,
            },
          },
        )
        .exec()
        .catch(() => undefined);
      throw error;
    }
  }

  private async sendToOneFcm(
    target: PushTarget,
    baseMessage: Omit<admin.messaging.Message, 'token' | 'tokens'>,
  ): Promise<PushSendResult> {
    try {
      await admin.messaging().send({
        ...baseMessage,
        token: target.token,
      });
      return { sent: true, channel: 'fcm', deviceId: target._id };
    } catch (e) {
      const code =
        typeof e === 'object' && e !== null && 'code' in e
          ? String((e as { code?: unknown }).code ?? '')
          : '';
      const msg = e instanceof Error ? e.message : String(e);
      const errText = [code, msg].filter(Boolean).join(' ').trim() || msg;
      this.logger.warn(
        `event=push_send_failed channel=fcm deviceId=${target._id} err=${errText}`,
      );
      const permanent = isPermanentPushTokenError(errText);
      if (permanent) {
        try {
          await this.devicesService.markTokenInvalid(target._id, errText.slice(0, 200));
        } catch {
          /* Mark failure does not affect the main flow */
        }
      }
      return {
        sent: false,
        channel: 'fcm',
        deviceId: target._id,
        error: errText.slice(0, 200),
        transient: !permanent,
      };
    }
  }
}
