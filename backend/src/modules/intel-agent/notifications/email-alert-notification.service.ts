import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Notification, NotificationDocument } from './schemas/notification.schema';
import { User, UserDocument } from '../../users/schemas/user.schema';
import { Monitor, MonitorDocument } from '../../monitors/schemas/monitor.schema';
import {
  MonitorSubscription,
  MonitorSubscriptionDocument,
} from '../../monitor-subscriptions/schemas/monitor-subscription.schema';
import { MailService } from '../../mail/mail.service';
import { LoggerService } from '../../logger';
import { normalizeLocale } from '../../../common/utils/locale.utils';

export type SendEmailAlertPayload = {
  userId: string;
  notificationId: string;
};

@Injectable()
export class EmailAlertNotificationService {
  private readonly logger: ReturnType<LoggerService['createLogger']>;

  constructor(
    @InjectModel(Notification.name) private readonly notificationModel: Model<NotificationDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Monitor.name) private readonly monitorModel: Model<MonitorDocument>,
    @InjectModel(MonitorSubscription.name)
    private readonly subscriptionModel: Model<MonitorSubscriptionDocument>,
    private readonly mail: MailService,
    private readonly config: ConfigService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(EmailAlertNotificationService.name);
  }

  private absoluteLink(link: string): string {
    const raw = link.trim();
    if (!raw) return '';
    if (/^https?:\/\//i.test(raw)) return raw;
    const origin = (
      this.config.get<string>('WEB_BASE_URL') ||
      this.config.get<string>('APP_PUBLIC_ORIGIN') ||
      ''
    )
      .trim()
      .replace(/\/+$/, '');
    if (!origin) return raw;
    return raw.startsWith('/') ? `${origin}${raw}` : `${origin}/${raw}`;
  }

  private async isEmailChannelStillOn(
    userId: string,
    monitorId: string,
  ): Promise<boolean> {
    const monitor = await this.monitorModel
      .findById(monitorId)
      .select({ userId: 1, isOfficial: 1, emailOnDevelopmentUpdate: 1 })
      .lean()
      .exec();
    if (!monitor) return false;
    if (!monitor.isOfficial && String(monitor.userId) === userId) {
      return Boolean(monitor.emailOnDevelopmentUpdate);
    }
    const sub = await this.subscriptionModel
      .findOne({
        monitorId: new Types.ObjectId(monitorId),
        userId: new Types.ObjectId(userId),
      })
      .select({ emailOnDevelopmentUpdate: 1 })
      .lean()
      .exec();
    return Boolean(sub?.emailOnDevelopmentUpdate);
  }

  async sendAlertEmail(payload: SendEmailAlertPayload): Promise<Record<string, unknown>> {
    const { userId, notificationId } = payload;
    if (!Types.ObjectId.isValid(notificationId) || !Types.ObjectId.isValid(userId)) {
      return { skipped: true, reason: 'invalid_ids' };
    }

    const notif = await this.notificationModel.findById(notificationId).exec();
    if (!notif) return { skipped: true, reason: 'notification_not_found' };
    if (String(notif.userId) !== userId) {
      return { skipped: true, reason: 'user_mismatch' };
    }

    notif.emailAttempts = (notif.emailAttempts ?? 0) + 1;
    notif.emailDeliveryStatus = 'sending';
    await notif.save();

    const user = await this.userModel
      .findById(userId)
      .select({ email: 1, locale: 1 })
      .lean()
      .exec();
    const email = String(user?.email ?? '').trim().toLowerCase();
    if (!email) {
      notif.emailDeliveryStatus = 'skipped';
      notif.lastEmailError = 'email_required';
      await notif.save();
      return { skipped: true, reason: 'email_required' };
    }

    const monitorId = String(notif.monitorId);
    const channelOn = await this.isEmailChannelStillOn(userId, monitorId);
    if (!channelOn) {
      notif.emailDeliveryStatus = 'skipped';
      notif.lastEmailError = 'email_channel_off';
      await notif.save();
      return { skipped: true, reason: 'email_channel_off' };
    }

    const lang = normalizeLocale(String(user?.locale ?? 'en'));
    const link = this.absoluteLink(String(notif.link ?? ''));
    try {
      const result = await this.mail.sendAlertEmail({
        to: email,
        lang,
        monitorTitle: String(notif.monitorTitle ?? ''),
        title: String(notif.title ?? ''),
        body: String(notif.body ?? ''),
        link,
      });
      if (!result.sent) {
        notif.emailDeliveryStatus = 'skipped';
        notif.lastEmailError = result.reason ?? 'not_sent';
        await notif.save();
        return { skipped: true, reason: result.reason ?? 'not_sent' };
      }
      notif.emailDeliveryStatus = 'delivered';
      notif.lastEmailError = '';
      await notif.save();
      this.logger.debug(
        `event=email_alert_delivered notificationId=${notificationId} userId=${userId}`,
      );
      return { sent: true };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      notif.emailDeliveryStatus = 'failed';
      notif.lastEmailError = msg.slice(0, 500);
      await notif.save();
      this.logger.warn(
        `event=email_alert_failed notificationId=${notificationId} err=${msg}`,
      );
      throw e;
    }
  }
}
