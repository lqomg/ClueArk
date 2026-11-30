import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { MonitorSubscriptionsService } from '../../monitor-subscriptions/monitor-subscriptions.service';
import { UserPreferencesService } from '../../users/user-preferences.service';
import { FeedItemTranslationService } from '../../feed-items/feed-item-translation.service';
import { textLooksLikeLocale } from '../../../common/utils/locale.utils';
import {
  normalizeMonitorTitleI18n,
  resolveMonitorTitleI18n,
} from '../../monitors/monitor-title-i18n.util';
import { LoggerService } from '../../logger';
import { AlertsService } from './alerts.service';
import { AlertNotificationService } from './alert-notification.service';
import { AlertTranslatedQuoteService } from './alert-translated-quote.service';
import { GateDecisionService, type GateDecisionStageInput } from './gate-decision.service';
import { resolveEffectiveAlertNotificationMode } from './alert-notification-mode.util';
import type { AlertNotificationMode, AlertReasonCode } from './schemas/monitor-alert.schema';
import { MonitorAlert, MonitorAlertDocument } from './schemas/monitor-alert.schema';
import type { UrgencyScoreResult } from './urgency-score';
import { DevelopmentsService } from '../developments/developments.service';
import {
  isEmailOnDevelopmentUpdateEnabled,
  isPushOnDevelopmentUpdateEnabled,
  resolveWakeNotifyPlan,
} from './wake-notify-plan.util';

/** Subscriber scale protection threshold (warn); see spec 4.2 for async job extension */
export const OFFICIAL_FANOUT_WARN_THRESHOLD = 500;

export type OfficialFanoutWakeParams = {
  monitorId: string;
  ownerUserId: string;
  monitorTitle: string;
  titleI18n: unknown;
  feedItemId: string;
  sourceId: string;
  clusterId: string | null;
  quote: string;
  developmentId?: string | null;
  developmentTitle?: string;
  developmentSummary?: string;
  authorScreenName: string;
  sourceDisplayName: string;
  itemTitle: string;
  itemPublishedAt: Date;
  itemIngestedAt: Date | null;
  requestedNotificationMode: AlertNotificationMode;
  reasonCode: AlertReasonCode;
  sourceRole: string;
  stages: GateDecisionStageInput[];
  llm: Parameters<GateDecisionService['record']>[0]['llm'];
  urgency: UrgencyScoreResult;
  recallOrigins?: string[];
  admissionOutcome?: 'admitted' | 'missed' | null;
  /** historical_backfill: canonical only, no subscriber fanout */
  fanoutSubscribers: boolean;
  /** Development created / copy changed; push according to each subscriber's own toggle */
  created: boolean;
  textChanged: boolean;
};

@Injectable()
export class AlertFanoutService {
  private readonly logger: LoggerService;

  constructor(
    @InjectModel(MonitorAlert.name) private readonly alertModel: Model<MonitorAlertDocument>,
    private readonly subscriptions: MonitorSubscriptionsService,
    private readonly alerts: AlertsService,
    private readonly alertNotify: AlertNotificationService,
    private readonly alertTranslatedQuote: AlertTranslatedQuoteService,
    private readonly decisions: GateDecisionService,
    private readonly userPreferences: UserPreferencesService,
    private readonly translations: FeedItemTranslationService,
    private readonly developments: DevelopmentsService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(AlertFanoutService.name);
  }

  /**
   * Official monitor wake: canonical Alert + optional subscriber fanout (locale-grouped translation + immediate notification).
   * @returns alertsCreated = canonical new count + replica new count (for upstream counting)
   */
  async fanoutWake(params: OfficialFanoutWakeParams): Promise<{ alertsCreated: number }> {
    const dedupeCluster =
      params.clusterId && Types.ObjectId.isValid(params.clusterId)
        ? params.clusterId
        : params.feedItemId;

    const decisionId = await this.decisions.record({
      monitorId: params.monitorId,
      userId: params.ownerUserId,
      feedItemId: params.feedItemId,
      sourceId: params.sourceId,
      clusterId: params.clusterId,
      finalAction: 'wake',
      stages: params.stages,
      sourceRole: params.sourceRole,
      llm: params.llm,
      notificationMode: params.requestedNotificationMode,
      itemTitle: params.itemTitle,
      itemPublishedAt: params.itemPublishedAt,
      sourceDisplayName: params.sourceDisplayName,
      recallOrigins: params.recallOrigins,
      admissionOutcome: params.admissionOutcome ?? 'admitted',
    });

    const ownerMode = resolveEffectiveAlertNotificationMode({
      requestedMode: params.requestedNotificationMode,
      itemIngestedAt: params.itemIngestedAt,
      monitorCreatedAt: null,
      itemPublishedAt: params.itemPublishedAt,
    });

    const canonicalDedupe = `${params.monitorId}:${params.ownerUserId}:${dedupeCluster}`;
    const { alert: canonical, created: canonicalCreated } = await this.alerts.createOrGet({
      monitorId: params.monitorId,
      userId: params.ownerUserId,
      feedItemId: params.feedItemId,
      sourceId: params.sourceId,
      clusterId: params.clusterId,
      quote: params.quote,
      developmentId: params.developmentId ?? null,
      developmentTitle: params.developmentTitle ?? '',
      developmentSummary: params.developmentSummary ?? '',
      sourceDisplayName: params.sourceDisplayName,
      authorScreenName: params.authorScreenName,
      reasonCode: params.reasonCode,
      dedupeKey: canonicalDedupe,
      notificationMode: ownerMode,
      publishedAt: params.itemPublishedAt,
      decisionId: decisionId || null,
      urgency: params.urgency,
      suppressReason: 'official_canonical',
    });

    if (decisionId) {
      await this.decisions.attachAlertId(decisionId, String(canonical._id));
    }
    if (params.developmentId) {
      await this.developments.attachAlertId(params.developmentId, String(canonical._id));
    }

    let copyCreated = 0;
    if (params.fanoutSubscribers) {
      copyCreated = await this.fanoutToSubscribers({
        ...params,
        decisionId: decisionId || null,
        dedupeCluster,
      });
    }

    return { alertsCreated: (canonicalCreated ? 1 : 0) + copyCreated };
  }

  private async fanoutToSubscribers(
    params: OfficialFanoutWakeParams & { decisionId: string | null; dedupeCluster: string },
  ): Promise<number> {
    const subs = await this.subscriptions.listByMonitor(params.monitorId);
    if (subs.length > OFFICIAL_FANOUT_WARN_THRESHOLD) {
      this.logger.warn(
        `event=fanout_subscriber_warn monitorId=${params.monitorId} count=${subs.length} threshold=${OFFICIAL_FANOUT_WARN_THRESHOLD}`,
      );
    }
    if (!subs.length) {
      this.logger.debug(`event=fanout_skip monitorId=${params.monitorId} reason=no_subscribers`);
      return 0;
    }

    type Pending = {
      userId: string;
      muted: boolean;
      pushOnDevelopmentUpdate: boolean;
      emailOnDevelopmentUpdate: boolean;
      notificationMode: AlertNotificationMode;
      dedupeKey: string;
      locale: string;
    };
    const pending: Pending[] = [];
    for (const sub of subs) {
      const mode = resolveEffectiveAlertNotificationMode({
        requestedMode: params.requestedNotificationMode,
        itemIngestedAt: params.itemIngestedAt,
        monitorCreatedAt: sub.createdAt,
        itemPublishedAt: params.itemPublishedAt,
      });
      let locale = 'en';
      try {
        locale = await this.userPreferences.getLocaleOrDefault(sub.userId);
      } catch {
        /* keep default */
      }
      pending.push({
        userId: sub.userId,
        muted: sub.muted,
        pushOnDevelopmentUpdate: isPushOnDevelopmentUpdateEnabled(sub.pushOnDevelopmentUpdate),
        emailOnDevelopmentUpdate: isEmailOnDevelopmentUpdateEnabled(sub.emailOnDevelopmentUpdate),
        notificationMode: mode,
        dedupeKey: `${params.monitorId}:${sub.userId}:${params.dedupeCluster}`.slice(0, 128),
        locale,
      });
    }

    const docs = pending.map((p) => ({
      monitorId: new Types.ObjectId(params.monitorId),
      userId: new Types.ObjectId(p.userId),
      feedItemId: new Types.ObjectId(params.feedItemId),
      sourceId: new Types.ObjectId(params.sourceId),
      clusterId:
        params.clusterId && Types.ObjectId.isValid(params.clusterId)
          ? new Types.ObjectId(params.clusterId)
          : null,
      quote: params.quote.slice(0, 4000),
      quoteLocale: '',
      translatedQuote: '',
      developmentId:
        params.developmentId && Types.ObjectId.isValid(params.developmentId)
          ? new Types.ObjectId(params.developmentId)
          : null,
      developmentTitle: String(params.developmentTitle ?? '').trim().slice(0, 300),
      developmentSummary: String(params.developmentSummary ?? '').trim().slice(0, 2000),
      sourceDisplayName: params.sourceDisplayName.slice(0, 200),
      authorScreenName: params.authorScreenName.slice(0, 64),
      reasonCode: params.reasonCode,
      urgencyScore: params.urgency.score,
      urgencyVersion: params.urgency.version,
      urgencyBreakdown: params.urgency.breakdown,
      dedupeKey: p.dedupeKey,
      notified: false,
      suppressReason: p.muted ? 'muted' : '',
      notificationMode: p.notificationMode,
      publishedAt: params.itemPublishedAt,
      decisionId:
        params.decisionId && Types.ObjectId.isValid(params.decisionId)
          ? new Types.ObjectId(params.decisionId)
          : null,
    }));

    let inserted = 0;
    try {
      const result = await this.alertModel.insertMany(docs, { ordered: false });
      inserted = result.length;
    } catch (e: unknown) {
      const err = e as { insertedDocs?: unknown[]; writeErrors?: unknown[]; message?: string };
      if (Array.isArray(err.insertedDocs)) {
        inserted = err.insertedDocs.length;
      } else {
        const msg = err.message ?? String(e);
        if (!msg.includes('duplicate key') && !msg.includes('E11000')) {
          this.logger.warn(`event=fanout_insert_fail monitorId=${params.monitorId} err=${msg}`);
        }
      }
    }

    const dedupeKeys = pending.map((p) => p.dedupeKey);
    const alerts = await this.alertModel
      .find({ dedupeKey: { $in: dedupeKeys } })
      .exec();
    const byUser = new Map(alerts.map((a) => [String(a.userId), a]));

    const byLocale = new Map<string, MonitorAlertDocument[]>();
    for (const p of pending) {
      const alert = byUser.get(p.userId);
      if (!alert) continue;
      if (String(alert.translatedQuote ?? '').trim()) continue;
      const list = byLocale.get(p.locale) ?? [];
      list.push(alert);
      byLocale.set(p.locale, list);
    }

    for (const [locale, group] of byLocale) {
      const quote = params.quote;
      let translated = quote;
      if (!textLooksLikeLocale(quote, locale as 'en' | 'zh-CN' | 'ja' | 'ko')) {
        try {
          const out = await this.translations.translatePlainText(quote, locale, {
            invocationContext: 'job',
            userId: params.ownerUserId,
            monitorId: params.monitorId,
          });
          translated = out.text || quote;
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          this.logger.warn(
            `event=fanout_translate_fail monitorId=${params.monitorId} locale=${locale} err=${msg}`,
          );
          translated = quote;
        }
      }
      const ids = group.map((a) => a._id);
      await this.alertModel
        .updateMany({ _id: { $in: ids } }, { $set: { translatedQuote: translated.slice(0, 4000) } })
        .exec();
      for (const a of group) {
        a.translatedQuote = translated;
      }
    }

    const nextTitle = String(params.developmentTitle ?? '').trim().slice(0, 300);
    const nextSummary = String(params.developmentSummary ?? '').trim().slice(0, 2000);
    if (nextTitle || nextSummary) {
      const copyIds = alerts.map((a) => a._id);
      if (copyIds.length) {
        await this.alertModel
          .updateMany(
            { _id: { $in: copyIds } },
            { $set: { developmentTitle: nextTitle, developmentSummary: nextSummary } },
          )
          .exec();
        for (const a of alerts) {
          a.developmentTitle = nextTitle;
          a.developmentSummary = nextSummary;
        }
      }
    }

    await this.notifySubscriberCopies({
      monitorTitle: params.monitorTitle,
      titleI18n: params.titleI18n,
      created: params.created,
      textChanged: params.textChanged,
      pending,
      byUser,
    });

    this.logger.debug(
      `event=fanout_done monitorId=${params.monitorId} subscribers=${subs.length} inserted=${inserted}`,
    );
    return inserted;
  }

  private async notifySubscriberCopies(params: {
    monitorTitle: string;
    titleI18n?: unknown;
    created: boolean;
    textChanged: boolean;
    pending: Array<{
      userId: string;
      muted: boolean;
      pushOnDevelopmentUpdate: boolean;
      emailOnDevelopmentUpdate: boolean;
      notificationMode: AlertNotificationMode;
    }>;
    byUser: Map<string, MonitorAlertDocument>;
  }): Promise<void> {
    const titleI18n = normalizeMonitorTitleI18n(params.titleI18n);
    for (const p of params.pending) {
      if (p.muted) continue;
      if (p.notificationMode !== 'realtime') continue;
      const plan = resolveWakeNotifyPlan({
        created: params.created,
        textChanged: params.textChanged,
        notifyPolicy: 'important',
        includeRoutineUpdates: p.pushOnDevelopmentUpdate,
      });
      if (!plan.createInbox) continue;
      const alert = params.byUser.get(p.userId);
      if (!alert) continue;
      if (String(alert.suppressReason ?? '').trim()) continue;
      try {
        let locale = 'en';
        try {
          locale = await this.userPreferences.getLocaleOrDefault(p.userId);
        } catch {
          /* keep default */
        }
        const monitorTitle = resolveMonitorTitleI18n(titleI18n, locale, params.monitorTitle);
        const translated = await this.alertTranslatedQuote.ensureAlertTranslatedQuote(
          alert,
          p.userId,
        );
        await this.alertNotify.notifyFromAlert({
          alert: translated,
          monitorTitle,
          enqueuePush: plan.enqueuePush,
          enqueueEmail: p.emailOnDevelopmentUpdate,
          developmentEvent: plan.developmentEvent ?? 'created',
        });
      } catch (e) {
        this.logger.warn(
          `event=fanout_notify_fail userId=${p.userId} err=${e instanceof Error ? e.message : String(e)}`,
        );
      }
    }
  }
}
