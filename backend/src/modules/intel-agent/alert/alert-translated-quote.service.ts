import { Injectable } from '@nestjs/common';
import { FeedItemTranslationService } from '../../feed-items/feed-item-translation.service';
import { UserPreferencesService } from '../../users/user-preferences.service';
import { textLooksLikeLocale } from '../../../common/utils/locale.utils';
import { LoggerService } from '../../logger';
import { AlertsService } from './alerts.service';
import type { MonitorAlertDocument } from './schemas/monitor-alert.schema';

/**
 * Before realtime notification, ensure alert.translatedQuote is in the owner user's language.
 * Reuse quote if it already looks like the target language; on translation failure degrade to the original text without blocking notification.
 */
@Injectable()
export class AlertTranslatedQuoteService {
  private readonly logger: LoggerService;

  constructor(
    private readonly alerts: AlertsService,
    private readonly translations: FeedItemTranslationService,
    private readonly userPreferences: UserPreferencesService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(AlertTranslatedQuoteService.name);
  }

  async ensureAlertTranslatedQuote(
    alert: MonitorAlertDocument,
    userId: string,
  ): Promise<MonitorAlertDocument> {
    const existing = String(alert.translatedQuote ?? '').trim();
    if (existing) return alert;

    const quote = String(alert.quote ?? '').trim();
    if (!quote) return alert;

    const alertId = String(alert._id);
    const monitorId = String(alert.monitorId);
    let locale;
    try {
      locale = await this.userPreferences.getLocaleOrDefault(userId);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.warn(`event=alert_quote_locale_fail alertId=${alertId} err=${msg}`);
      return alert;
    }

    let translated = quote;
    if (!textLooksLikeLocale(quote, locale)) {
      try {
        const out = await this.translations.translatePlainText(quote, locale, {
          invocationContext: 'job',
          userId,
          monitorId,
        });
        translated = out.text || quote;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        this.logger.warn(`event=alert_quote_translate_fail alertId=${alertId} err=${msg}`);
        translated = quote;
      }
    }

    try {
      await this.alerts.setTranslatedQuote(alertId, translated);
      alert.translatedQuote = translated;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.warn(`event=alert_quote_save_fail alertId=${alertId} err=${msg}`);
    }
    return alert;
  }
}
