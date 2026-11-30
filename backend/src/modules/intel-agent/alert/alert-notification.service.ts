import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { NotificationsService } from '../notifications/notifications.service';
import { AlertsService } from './alerts.service';
import type { MonitorAlertDocument } from './schemas/monitor-alert.schema';
import { FeedItem, FeedItemDocument } from '../../feed-items/schemas/feed-item.schema';
import { pickNotificationSourceLink } from '../notifications/notification-link.util';
import { LoggerService } from '../../logger';
import { UserPreferencesService } from '../../users/user-preferences.service';
import { DevelopmentsReadLocalizationService } from '../developments/developments-read-localization.service';
import type { DevelopmentListItem } from '../developments/developments.service';

export type AlertNotifyResult = 'notified' | 'already_notified' | 'skipped';

@Injectable()
export class AlertNotificationService {
  private readonly logger: LoggerService;

  constructor(
    private readonly alerts: AlertsService,
    private readonly notifications: NotificationsService,
    @InjectModel(FeedItem.name) private readonly feedItemModel: Model<FeedItemDocument>,
    private readonly userPreferences: UserPreferencesService,
    private readonly developmentsLocalize: DevelopmentsReadLocalizationService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(AlertNotificationService.name);
  }

  /**
   * Send notification from Alert: prefer translated development title/summary; otherwise fall back to quote.
   * historical_backfill / unsuppressed suppress → skip.
   * Already notified: skip by default; on enqueuePush refresh the existing bell and push again without inserting a second row.
   */
  async notifyFromAlert(params: {
    alert: MonitorAlertDocument;
    monitorTitle: string;
    allowSuppressReasons?: string[];
    enqueuePush?: boolean;
    /** Monitor email channel; default false */
    enqueueEmail?: boolean;
    /** Default created */
    developmentEvent?: 'created' | 'updated';
  }): Promise<AlertNotifyResult> {
    const alert = params.alert;
    const alertId = String(alert._id);
    const enqueuePush = params.enqueuePush !== false;
    const enqueueEmail = params.enqueueEmail === true;
    if (alert.notificationMode === 'historical_backfill') {
      this.logger.debug(`event=alert_notify_skip alertId=${alertId} reason=historical_backfill`);
      return 'skipped';
    }
    const suppress = String(alert.suppressReason ?? '');
    if (suppress && !params.allowSuppressReasons?.includes(suppress)) {
      this.logger.debug(
        `event=alert_notify_skip alertId=${alertId} reason=suppress:${suppress}`,
      );
      return 'skipped';
    }

    if (alert.notified && !enqueuePush && !enqueueEmail) {
      this.logger.debug(`event=alert_notify_skip alertId=${alertId} reason=already_notified`);
      return 'already_notified';
    }

    const userId = String(alert.userId);
    let locale = 'zh-CN';
    try {
      locale = await this.userPreferences.getLocaleOrDefault(userId);
    } catch {
      /* keep default */
    }

    const { title, body } = await this.resolveNotifyCopy(alert, locale);
    if (!title && !body) {
      this.logger.debug(`event=alert_notify_skip alertId=${alertId} reason=empty_body`);
      return 'skipped';
    }

    const feedItemId = alert.feedItemId ? String(alert.feedItemId) : '';
    const developmentId = alert.developmentId ? String(alert.developmentId) : '';
    let feedItemLink: string | null = null;
    if (feedItemId) {
      const feed = await this.feedItemModel
        .findById(feedItemId)
        .select({ link: 1 })
        .lean()
        .exec();
      feedItemLink = typeof feed?.link === 'string' ? feed.link : null;
    }
    const fallbackLink = developmentId
      ? `/app/topics/${String(alert.monitorId)}?developmentId=${encodeURIComponent(developmentId)}`
      : `/app/topics/${String(alert.monitorId)}?alertId=${encodeURIComponent(alertId)}`;
    const link = developmentId
      ? fallbackLink
      : pickNotificationSourceLink({ feedItemLink, fallbackLink });
    const copyTitle = (title || body).slice(0, 300);
    const copyBody = (body || title).slice(0, 500);
    const dedupeKey = `alert:${alert.dedupeKey}`;

    if (alert.notified) {
      const refreshed = await this.notifications.refreshFromAlertAndPush({
        userId,
        dedupeKey,
        title: copyTitle,
        body: copyBody,
        enqueuePush,
        enqueueEmail,
      });
      this.logger.debug(
        `event=alert_notify_repush alertId=${alertId} refreshed=${refreshed}`,
      );
      return refreshed ? 'notified' : 'already_notified';
    }

    const created = await this.notifications.createFromAlert({
      userId,
      monitorId: String(alert.monitorId),
      alertId,
      dedupeKey,
      title: copyTitle,
      body: copyBody,
      link,
      monitorTitle: params.monitorTitle.slice(0, 200),
      feedItemId: feedItemId || null,
      clusterId: alert.clusterId ? String(alert.clusterId) : null,
      enqueuePush,
      enqueueEmail,
      developmentEvent: params.developmentEvent === 'updated' ? 'updated' : 'created',
    });

    await this.alerts.markNotified(alertId);
    if (created) {
      this.logger.debug(
        `event=alert_notified alertId=${alertId} monitorId=${String(alert.monitorId)}`,
      );
      return 'notified';
    }
    this.logger.debug(
      `event=alert_notified_dedupe alertId=${alertId} monitorId=${String(alert.monitorId)}`,
    );
    return 'already_notified';
  }

  private async resolveNotifyCopy(
    alert: MonitorAlertDocument,
    locale: string,
  ): Promise<{ title: string; body: string }> {
    const devTitle = String(alert.developmentTitle ?? '').trim();
    const devSummary = String(alert.developmentSummary ?? '').trim();
    const developmentId = alert.developmentId ? String(alert.developmentId) : '';

    if (devTitle || devSummary) {
      if (developmentId) {
        const stub = {
          id: developmentId,
          title: devTitle || devSummary,
          summary: devSummary || devTitle,
        } as DevelopmentListItem;
        try {
          const [localized] = await this.developmentsLocalize.localizeDevelopments(
            [stub],
            locale,
            {
              userId: String(alert.userId),
              monitorId: String(alert.monitorId),
            },
          );
          return {
            title: String(localized?.title ?? stub.title).trim().slice(0, 280),
            body: String(localized?.summary ?? stub.summary).trim().slice(0, 280),
          };
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          this.logger.warn(
            `event=alert_notify_localize_fail alertId=${String(alert._id)} err=${msg}`,
          );
        }
      }
      return {
        title: (devTitle || devSummary).slice(0, 280),
        body: (devSummary || devTitle).slice(0, 280),
      };
    }

    const quote = String(alert.translatedQuote || alert.quote || '')
      .trim()
      .slice(0, 280);
    return { title: quote, body: quote };
  }
}
