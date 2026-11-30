import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { I18nService } from 'nestjs-i18n';
import {
  MonitorAlert,
  MonitorAlertDocument,
  type AlertNotificationMode,
  type AlertReasonCode,
  type UrgencyBreakdown,
} from './schemas/monitor-alert.schema';
import { LoggerService } from '../../logger';
import { Source, SourceDocument } from '../../sources/schemas/source.schema';
import { OBJECT_STORAGE, type ObjectStorage } from '../../object-storage/object-storage.types';
import { loadSourceAvatarUrlByIds } from '../../sources/source-avatar-lookup.util';
import type { UrgencyScoreResult } from './urgency-score';

export type CreateAlertInput = {
  monitorId: string;
  userId: string;
  feedItemId: string;
  sourceId: string;
  clusterId: string | null;
  quote: string;
  quoteLocale?: string;
  translatedQuote?: string;
  developmentId?: string | null;
  developmentTitle?: string;
  developmentSummary?: string;
  sourceDisplayName?: string;
  authorScreenName?: string;
  reasonCode: AlertReasonCode;
  dedupeKey: string;
  notificationMode: AlertNotificationMode;
  publishedAt: Date;
  suppressReason?: string;
  decisionId?: string | null;
  urgency?: UrgencyScoreResult | null;
};

export type AlertListItem = {
  id: string;
  monitorId: string;
  feedItemId: string;
  sourceId: string;
  clusterId: string | null;
  quote: string;
  quoteLocale: string;
  translatedQuote: string;
  sourceDisplayName: string;
  sourceAvatarUrl: string | null;
  authorScreenName: string;
  reasonCode: AlertReasonCode;
  urgencyScore: number | null;
  urgencyVersion: string | null;
  urgencyBreakdown: UrgencyBreakdown | null;
  notified: boolean;
  suppressReason: string;
  notificationMode: AlertNotificationMode;
  publishedAt: string;
  createdAt: string;
  decisionId: string | null;
};

@Injectable()
export class AlertsService {
  private readonly logger: LoggerService;
  private readonly resolveAvatarUrl = (key: string | null): string | null =>
    key && this.storage.isEnabled() ? this.storage.publicUrl(key) : null;

  constructor(
    @InjectModel(MonitorAlert.name) private readonly alertModel: Model<MonitorAlertDocument>,
    @InjectModel(Source.name) private readonly sourceModel: Model<SourceDocument>,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    private readonly i18n: I18nService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(AlertsService.name);
  }

  serialize(
    doc: MonitorAlertDocument | Record<string, unknown>,
    avatarBySourceId?: Map<string, string | null>,
  ): AlertListItem {
    const row = doc as Record<string, unknown>;
    const id = String(row._id ?? '');
    const sourceId = String(row.sourceId ?? '');
    return {
      id,
      monitorId: String(row.monitorId ?? ''),
      feedItemId: String(row.feedItemId ?? ''),
      sourceId,
      clusterId: row.clusterId ? String(row.clusterId) : null,
      quote: String(row.quote ?? ''),
      quoteLocale: String(row.quoteLocale ?? ''),
      translatedQuote: String(row.translatedQuote ?? ''),
      sourceDisplayName: String(row.sourceDisplayName ?? ''),
      sourceAvatarUrl: avatarBySourceId?.get(sourceId) ?? null,
      authorScreenName: String(row.authorScreenName ?? ''),
      reasonCode: row.reasonCode as AlertReasonCode,
      urgencyScore:
        typeof row.urgencyScore === 'number' && Number.isFinite(row.urgencyScore)
          ? row.urgencyScore
          : null,
      urgencyVersion:
        typeof row.urgencyVersion === 'string' && row.urgencyVersion.trim()
          ? row.urgencyVersion.trim()
          : null,
      urgencyBreakdown: (row.urgencyBreakdown as UrgencyBreakdown | null | undefined) ?? null,
      notified: Boolean(row.notified),
      suppressReason: String(row.suppressReason ?? ''),
      notificationMode: row.notificationMode as AlertNotificationMode,
      publishedAt: row.publishedAt
        ? new Date(row.publishedAt as Date).toISOString()
        : new Date(0).toISOString(),
      createdAt: row.createdAt
        ? new Date(row.createdAt as Date).toISOString()
        : new Date(0).toISOString(),
      decisionId: row.decisionId ? String(row.decisionId) : null,
    };
  }

  /**
   * Idempotent write: if the same dedupeKey exists, return the existing document (do not overwrite the original).
   */
  async createOrGet(input: CreateAlertInput): Promise<{
    alert: MonitorAlertDocument;
    created: boolean;
  }> {
    const existing = await this.alertModel.findOne({ dedupeKey: input.dedupeKey }).exec();
    if (existing) {
      return { alert: existing, created: false };
    }

    const quote = String(input.quote ?? '').trim().slice(0, 4000);
    if (!quote) {
      throw new Error('alert_quote_empty');
    }

    try {
      const alert = await this.alertModel.create({
        monitorId: new Types.ObjectId(input.monitorId),
        userId: new Types.ObjectId(input.userId),
        feedItemId: new Types.ObjectId(input.feedItemId),
        sourceId: new Types.ObjectId(input.sourceId),
        clusterId:
          input.clusterId && Types.ObjectId.isValid(input.clusterId)
            ? new Types.ObjectId(input.clusterId)
            : null,
        quote,
        quoteLocale: String(input.quoteLocale ?? '').slice(0, 16),
        translatedQuote: String(input.translatedQuote ?? '').slice(0, 4000),
        developmentId:
          input.developmentId && Types.ObjectId.isValid(input.developmentId)
            ? new Types.ObjectId(input.developmentId)
            : null,
        developmentTitle: String(input.developmentTitle ?? '').trim().slice(0, 300),
        developmentSummary: String(input.developmentSummary ?? '').trim().slice(0, 2000),
        sourceDisplayName: String(input.sourceDisplayName ?? '').slice(0, 200),
        authorScreenName: String(input.authorScreenName ?? '').slice(0, 64),
        reasonCode: input.reasonCode,
        urgencyScore: input.urgency?.score ?? null,
        urgencyVersion: input.urgency?.version ?? null,
        urgencyBreakdown: input.urgency?.breakdown ?? null,
        dedupeKey: input.dedupeKey.slice(0, 128),
        notified: false,
        suppressReason: String(input.suppressReason ?? '').slice(0, 200),
        notificationMode: input.notificationMode,
        publishedAt: input.publishedAt,
        decisionId:
          input.decisionId && Types.ObjectId.isValid(input.decisionId)
            ? new Types.ObjectId(input.decisionId)
            : null,
      });
      this.logger.debug(
        `event=alert_created alertId=${String(alert._id)} monitorId=${input.monitorId} reason=${input.reasonCode} urgency=${input.urgency?.score ?? 'null'}`,
      );
      return { alert, created: true };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.includes('duplicate key')) {
        const dup = await this.alertModel.findOne({ dedupeKey: input.dedupeKey }).exec();
        if (dup) return { alert: dup, created: false };
      }
      throw e;
    }
  }

  async markNotified(alertId: string): Promise<void> {
    if (!Types.ObjectId.isValid(alertId)) return;
    await this.alertModel
      .updateOne({ _id: new Types.ObjectId(alertId) }, { $set: { notified: true } })
      .exec();
  }

  async findById(alertId: string): Promise<MonitorAlertDocument | null> {
    if (!Types.ObjectId.isValid(alertId)) return null;
    return this.alertModel.findById(new Types.ObjectId(alertId)).exec();
  }

  async setSuppressReason(alertId: string, suppressReason: string): Promise<void> {
    if (!Types.ObjectId.isValid(alertId)) return;
    await this.alertModel
      .updateOne(
        { _id: new Types.ObjectId(alertId) },
        { $set: { suppressReason: suppressReason.slice(0, 200) } },
      )
      .exec();
  }

  /** Batch-write unnotified replicas under the same feedItem to suppress (e.g. same_state / invalid cascade). */
  async setSuppressReasonForFeedItem(
    monitorId: string,
    feedItemId: string,
    suppressReason: string,
    opts?: { fromReasons?: string[] },
  ): Promise<void> {
    if (!Types.ObjectId.isValid(monitorId) || !Types.ObjectId.isValid(feedItemId)) return;
    const filter: Record<string, unknown> = {
      monitorId: new Types.ObjectId(monitorId),
      feedItemId: new Types.ObjectId(feedItemId),
      notified: false,
    };
    if (opts?.fromReasons?.length) {
      filter.suppressReason = { $in: opts.fromReasons };
    }
    await this.alertModel
      .updateMany(filter, { $set: { suppressReason: suppressReason.slice(0, 200) } })
      .exec();
  }

  async setTranslatedQuote(alertId: string, translatedQuote: string): Promise<void> {
    if (!Types.ObjectId.isValid(alertId)) return;
    await this.alertModel
      .updateOne(
        { _id: new Types.ObjectId(alertId) },
        { $set: { translatedQuote: translatedQuote.trim().slice(0, 4000) } },
      )
      .exec();
  }

  async listForMonitor(
    monitorId: string,
    opts: { page?: number; pageSize?: number; recentHours?: number; userId?: string } = {},
  ): Promise<{ items: AlertListItem[]; total: number; page: number; pageSize: number }> {
    if (!Types.ObjectId.isValid(monitorId)) {
      throw new NotFoundException(this.i18n.t('error.monitor_not_found'));
    }
    const page = Math.max(1, opts.page ?? 1);
    const pageSize = Math.min(50, Math.max(1, opts.pageSize ?? 20));
    const filter: Record<string, unknown> = {
      monitorId: new Types.ObjectId(monitorId),
    };
    if (opts.userId && Types.ObjectId.isValid(opts.userId)) {
      filter.userId = new Types.ObjectId(opts.userId);
    }
    if (opts.recentHours && opts.recentHours > 0) {
      filter.publishedAt = {
        $gte: new Date(Date.now() - opts.recentHours * 3600_000),
      };
    }
    const [total, rows] = await Promise.all([
      this.alertModel.countDocuments(filter).exec(),
      this.alertModel
        .find(filter)
        .sort({ publishedAt: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean()
        .exec(),
    ]);
    const avatarBySourceId = await loadSourceAvatarUrlByIds(
      this.sourceModel,
      this.resolveAvatarUrl,
      rows.map((r) => String((r as { sourceId?: Types.ObjectId }).sourceId ?? '')),
    );
    return {
      items: rows.map((r) =>
        this.serialize(r as unknown as Record<string, unknown>, avatarBySourceId),
      ),
      total,
      page,
      pageSize,
    };
  }

  async getOne(
    monitorId: string,
    alertId: string,
    userId?: string,
  ): Promise<AlertListItem | null> {
    if (!Types.ObjectId.isValid(monitorId) || !Types.ObjectId.isValid(alertId)) {
      return null;
    }
    const filter: Record<string, unknown> = {
      _id: new Types.ObjectId(alertId),
      monitorId: new Types.ObjectId(monitorId),
    };
    if (userId && Types.ObjectId.isValid(userId)) {
      filter.userId = new Types.ObjectId(userId);
    }
    const row = await this.alertModel.findOne(filter).lean().exec();
    if (!row) return null;
    const sourceId = String((row as { sourceId?: Types.ObjectId }).sourceId ?? '');
    const avatarBySourceId = await loadSourceAvatarUrlByIds(
      this.sourceModel,
      this.resolveAvatarUrl,
      [sourceId],
    );
    return this.serialize(row as unknown as Record<string, unknown>, avatarBySourceId);
  }

  /**
   * Idempotently copy Alert from fromUser to toUser (canonical owner).
   * After official promote the owner side has no historical Alert; metrics filtered by owner yield lastActivityAt=null;
   * Copy preserves subscriber replicas and only fills the system owner side, avoiding takeover of the subscriber list.
   */
  async cloneAlertsForNewOwner(
    monitorId: string,
    fromUserId: string,
    toUserId: string,
  ): Promise<{ copied: number; skipped: number }> {
    if (
      !Types.ObjectId.isValid(monitorId) ||
      !Types.ObjectId.isValid(fromUserId) ||
      !Types.ObjectId.isValid(toUserId) ||
      fromUserId === toUserId
    ) {
      return { copied: 0, skipped: 0 };
    }
    const mid = new Types.ObjectId(monitorId);
    const fromOid = new Types.ObjectId(fromUserId);
    const toOid = new Types.ObjectId(toUserId);

    const [sourceRows, existingKeys] = await Promise.all([
      this.alertModel
        .find({ monitorId: mid, userId: fromOid })
        .lean()
        .exec(),
      this.alertModel
        .find({ monitorId: mid, userId: toOid })
        .select({ dedupeKey: 1 })
        .lean()
        .exec(),
    ]);
    if (!sourceRows.length) return { copied: 0, skipped: 0 };

    const existing = new Set(
      existingKeys.map((r) => String((r as { dedupeKey?: string }).dedupeKey ?? '')).filter(Boolean),
    );
    const docs: Record<string, unknown>[] = [];
    let skipped = 0;
    for (const row of sourceRows) {
      const oldKey = String((row as { dedupeKey?: string }).dedupeKey ?? '');
      const feedItemId = String((row as { feedItemId?: Types.ObjectId }).feedItemId ?? '');
      const newKey = rewriteAlertDedupeKey(oldKey, monitorId, fromUserId, toUserId, feedItemId);
      if (!newKey || existing.has(newKey)) {
        skipped += 1;
        continue;
      }
      existing.add(newKey);
      const clusterId = (row as { clusterId?: Types.ObjectId | null }).clusterId;
      const decisionId = (row as { decisionId?: Types.ObjectId | null }).decisionId;
      docs.push({
        monitorId: mid,
        userId: toOid,
        feedItemId: (row as { feedItemId: Types.ObjectId }).feedItemId,
        sourceId: (row as { sourceId: Types.ObjectId }).sourceId,
        clusterId: clusterId ?? null,
        quote: String((row as { quote?: string }).quote ?? '').slice(0, 4000),
        quoteLocale: String((row as { quoteLocale?: string }).quoteLocale ?? '').slice(0, 16),
        translatedQuote: String((row as { translatedQuote?: string }).translatedQuote ?? '').slice(
          0,
          4000,
        ),
        sourceDisplayName: String((row as { sourceDisplayName?: string }).sourceDisplayName ?? '').slice(
          0,
          200,
        ),
        authorScreenName: String((row as { authorScreenName?: string }).authorScreenName ?? '').slice(
          0,
          64,
        ),
        reasonCode: (row as { reasonCode: AlertReasonCode }).reasonCode,
        urgencyScore: (row as { urgencyScore?: number | null }).urgencyScore ?? null,
        urgencyVersion: (row as { urgencyVersion?: string | null }).urgencyVersion ?? null,
        urgencyBreakdown: (row as { urgencyBreakdown?: UrgencyBreakdown | null }).urgencyBreakdown ?? null,
        dedupeKey: newKey.slice(0, 128),
        notified: true,
        suppressReason: String(
          (row as { suppressReason?: string }).suppressReason || 'official_canonical_backfill',
        ).slice(0, 200),
        notificationMode: (row as { notificationMode?: AlertNotificationMode }).notificationMode ?? 'historical_backfill',
        publishedAt: (row as { publishedAt: Date }).publishedAt,
        decisionId: decisionId ?? null,
        createdAt: (row as { createdAt?: Date }).createdAt ?? new Date(),
        updatedAt: new Date(),
      });
    }

    if (!docs.length) return { copied: 0, skipped };

    try {
      await this.alertModel.insertMany(docs, { ordered: false });
      this.logger.log(
        `event=alert_clone_owner monitorId=${monitorId} from=${fromUserId} to=${toUserId} copied=${docs.length} skipped=${skipped}`,
      );
      return { copied: docs.length, skipped };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      // insertMany may still write successful rows when some keys duplicate
      if (msg.includes('duplicate key') || (e as { code?: number })?.code === 11000) {
        this.logger.warn(
          `event=alert_clone_owner_partial monitorId=${monitorId} from=${fromUserId} to=${toUserId} err=${msg}`,
        );
        return { copied: docs.length, skipped };
      }
      throw e;
    }
  }
}

/** Replace fromUserId in dedupeKey with toUserId; rebuild as monitor:user:feedItem when unparseable. */
export function rewriteAlertDedupeKey(
  oldKey: string,
  monitorId: string,
  fromUserId: string,
  toUserId: string,
  feedItemId?: string,
): string {
  const key = String(oldKey ?? '').trim();
  const needle = `:${fromUserId}:`;
  if (key.includes(needle)) {
    return key.replace(needle, `:${toUserId}:`).slice(0, 128);
  }
  if (key.startsWith(`${monitorId}:${fromUserId}`)) {
    return key.replace(`${monitorId}:${fromUserId}`, `${monitorId}:${toUserId}`).slice(0, 128);
  }
  const fid = feedItemId && Types.ObjectId.isValid(feedItemId) ? feedItemId : 'unknown';
  return `${monitorId}:${toUserId}:${fid}`.slice(0, 128);
}
