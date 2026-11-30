import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Monitor, MonitorDocument } from '../monitors/schemas/monitor.schema';
import { normalizePublicMonitorCategory, type PublicMonitorCategory } from '../monitors/public-monitor-category';
import { UsersService } from '../users/users.service';
import { MonitorSubscriptionsService } from '../monitor-subscriptions/monitor-subscriptions.service';
import { SystemSettingsService } from '../system-settings/system-settings.service';
import {
  copySlotNeedsTranslation,
  hasOfficialZhCnCopy,
  normalizeMonitorDescriptionI18n,
  normalizeMonitorTitleI18n,
  pickCanonicalDescription,
  pickCanonicalTitle,
  resolveMonitorTitleI18n,
  seedMonitorCopyI18n,
  type MonitorDescriptionI18nMap,
  type MonitorTitleI18nMap,
} from '../monitors/monitor-title-i18n.util';
import { LoggerService } from '../logger';
import { AlertsService } from '../intel-agent/alert/alerts.service';
import type { AdminPatchOfficialMonitorDto } from './dto/admin-patch-official-monitor.dto';
import type { AdminPromoteOfficialMonitorDto } from './dto/admin-promote-official-monitor.dto';
import type { AdminPreviewOfficialI18nDto } from './dto/admin-preview-official-i18n.dto';
import { FeedSimEmbeddingService } from '../feed-items/feed-sim-embedding.service';
import { FeedItemTranslationService } from '../feed-items/feed-item-translation.service';
import {
  detectTextLocale,
  SUPPORTED_LOCALES,
  textLooksLikeLocale,
  type SupportedLocale,
} from '../../common/utils/locale.utils';

export type OfficialMonitorAdminItem = {
  id: string;
  title: string;
  description: string;
  topicPrompt: string;
  titleI18n: Record<string, string>;
  descriptionI18n: Record<string, string>;
  isOfficial: boolean;
  pausedAt: string | null;
  createStatus: string;
  createStep: string;
  sourceCount: number;
  subscriberCount: number;
  displayOrder: number;
  publicCategory: PublicMonitorCategory;
  coverImageUrl: string;
  createdAt: string;
  updatedAt: string;
};

@Injectable()
export class OfficialMonitorsAdminService {
  private readonly logger: LoggerService;

  constructor(
    @InjectModel(Monitor.name) private readonly monitorModel: Model<MonitorDocument>,
    private readonly users: UsersService,
    private readonly subscriptions: MonitorSubscriptionsService,
    private readonly systemSettings: SystemSettingsService,
    private readonly embeddings: FeedSimEmbeddingService,
    private readonly alerts: AlertsService,
    private readonly translations: FeedItemTranslationService,
    private readonly config: ConfigService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(OfficialMonitorsAdminService.name);
  }

  private systemEmail(): string {
    return (this.config.get<string>('SYSTEM_USER_EMAIL') || 'system@clueark.local')
      .trim()
      .toLowerCase();
  }

  private toItem(
    row: Record<string, unknown>,
    subscriberCount: number,
  ): OfficialMonitorAdminItem {
    return {
      id: String(row._id),
      title: String(row.title ?? ''),
      description: String(row.description ?? ''),
      topicPrompt: String(row.topicPrompt ?? ''),
      titleI18n: normalizeMonitorTitleI18n(row.titleI18n) as Record<string, string>,
      descriptionI18n: normalizeMonitorDescriptionI18n(row.descriptionI18n) as Record<
        string,
        string
      >,
      isOfficial: Boolean(row.isOfficial),
      pausedAt: row.pausedAt
        ? new Date(row.pausedAt as Date).toISOString()
        : null,
      createStatus: String(row.createStatus ?? 'ready'),
      createStep: String(row.createStep ?? 'done'),
      sourceCount: Array.isArray(row.sourceIds) ? row.sourceIds.length : 0,
      subscriberCount,
      displayOrder: Number.isFinite(Number(row.displayOrder))
        ? Math.floor(Number(row.displayOrder))
        : 0,
      publicCategory: normalizePublicMonitorCategory(row.publicCategory),
      coverImageUrl: String(row.coverImageUrl ?? ''),
      createdAt: row.createdAt
        ? new Date(row.createdAt as Date).toISOString()
        : new Date(0).toISOString(),
      updatedAt: row.updatedAt
        ? new Date(row.updatedAt as Date).toISOString()
        : new Date(0).toISOString(),
    };
  }

  async list(): Promise<OfficialMonitorAdminItem[]> {
    const rows = await this.monitorModel
      .find({ isOfficial: true, deletedAt: null })
      .sort({ displayOrder: 1, createdAt: -1 })
      .lean()
      .exec();
    const ids = rows.map((r) => String(r._id));
    const counts = await this.subscriptions.countByMonitorIds(ids);
    return rows.map((r) =>
      this.toItem(r as Record<string, unknown>, counts.get(String(r._id)) ?? 0),
    );
  }

  private async nextDisplayOrder(): Promise<number> {
    const last = await this.monitorModel
      .find({ isOfficial: true, deletedAt: null })
      .sort({ displayOrder: -1 })
      .select({ displayOrder: 1 })
      .limit(1)
      .lean()
      .exec();
    const current = Number(last[0]?.displayOrder);
    const base = Number.isFinite(current) ? Math.floor(current) : 0;
    return base + 10;
  }

  async reorder(orderedIds: string[]): Promise<OfficialMonitorAdminItem[]> {
    const unique = [...new Set(orderedIds)];
    if (unique.length !== orderedIds.length) {
      throw new BadRequestException('duplicate_official_id');
    }
    const oids = unique.map((id) => new Types.ObjectId(id));
    const rows = await this.monitorModel
      .find({ _id: { $in: oids }, isOfficial: true, deletedAt: null })
      .select({ _id: 1 })
      .lean()
      .exec();
    if (rows.length !== oids.length) {
      throw new BadRequestException('official_monitor_not_found');
    }
    await this.monitorModel.bulkWrite(
      unique.map((id, index) => ({
        updateOne: {
          filter: { _id: new Types.ObjectId(id), isOfficial: true, deletedAt: null },
          update: { $set: { displayOrder: index * 10 } },
        },
      })),
    );
    this.logger.log(`event=official_monitor_reorder count=${unique.length}`);
    return this.list();
  }

  /**
   * Promote an existing monitor to official: move owner to system user; keep source/gate/development pipelines.
   * Auto-subscribe the former owner so the monitor does not appear deleted.
   * Idempotently copy historical Alerts to the system owner so snapshot lastActivityAt stays readable.
   */
  async promote(dto: AdminPromoteOfficialMonitorDto): Promise<OfficialMonitorAdminItem> {
    const monitorId = dto.monitorId.trim();
    if (!Types.ObjectId.isValid(monitorId)) {
      throw new NotFoundException('monitor_not_found');
    }
    const doc = await this.monitorModel
      .findOne({ _id: new Types.ObjectId(monitorId), deletedAt: null })
      .exec();
    if (!doc) throw new NotFoundException('monitor_not_found');
    if (doc.isOfficial) {
      throw new BadRequestException('already_official');
    }
    if (doc.createStatus !== 'ready') {
      throw new BadRequestException('monitor_not_ready');
    }

    // Auto-fill missing locale slots before save; single failure clears slot only—do not block promote.
    const completed = await this.completeOfficialCopyI18n({
      title: String(doc.title ?? ''),
      description: String(doc.description ?? ''),
      titleI18n: dto.titleI18n,
      descriptionI18n: dto.descriptionI18n,
    });
    const titleI18n = completed.titleI18n;
    const descriptionI18n = completed.descriptionI18n;
    if (!hasOfficialZhCnCopy(titleI18n, descriptionI18n)) {
      throw new BadRequestException('official_zh_cn_copy_required');
    }

    const systemUserId = await this.users.ensureSystemUser(this.systemEmail());
    const prevOwner = String(doc.userId);
    const prevOfficial = Boolean(doc.isOfficial);
    const prevPausedAt = doc.pausedAt ?? null;
    const prevTitleI18n = doc.titleI18n;
    const prevDescriptionI18n = doc.descriptionI18n;
    const prevTitle = doc.title;
    const prevDescription = doc.description;
    const prevDisplayOrder = Number.isFinite(Number(doc.displayOrder))
      ? Math.floor(Number(doc.displayOrder))
      : 0;

    doc.userId = new Types.ObjectId(systemUserId);
    doc.isOfficial = true;
    doc.pausedAt = null;
    doc.displayOrder = await this.nextDisplayOrder();
    doc.publicCategory = normalizePublicMonitorCategory(dto.publicCategory);
    doc.titleI18n = titleI18n as never;
    doc.descriptionI18n = descriptionI18n as never;
    doc.title = pickCanonicalTitle(titleI18n, String(doc.title ?? ''));
    doc.description = pickCanonicalDescription(
      descriptionI18n,
      String(doc.description ?? ''),
    );
    await doc.save();

    if (prevOwner && prevOwner !== systemUserId) {
      try {
        await this.subscriptions.subscribe(monitorId, prevOwner);
      } catch (err) {
        // Rollback: former owner must stay owner or subscribed so monitor does not vanish in product
        doc.userId = new Types.ObjectId(prevOwner);
        doc.isOfficial = prevOfficial;
        doc.pausedAt = prevPausedAt;
        doc.titleI18n = prevTitleI18n;
        doc.descriptionI18n = prevDescriptionI18n;
        doc.title = prevTitle;
        doc.description = prevDescription;
        doc.displayOrder = prevDisplayOrder;
        await doc.save();
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(
          `event=official_monitor_promote_rollback id=${monitorId} user=${prevOwner} err=${msg}`,
        );
        throw new BadRequestException('official_promote_subscribe_failed');
      }

      try {
        const clone = await this.alerts.cloneAlertsForNewOwner(
          monitorId,
          prevOwner,
          systemUserId,
        );
        this.logger.log(
          `event=official_monitor_promote_clone id=${monitorId} copied=${clone.copied} skipped=${clone.skipped}`,
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(
          `event=official_monitor_promote_clone_fail id=${monitorId} err=${msg}`,
        );
      }
    }

    await doc.save();

    this.logger.log(
      `event=official_monitor_promote id=${monitorId} fromUser=${prevOwner} toSystem=${systemUserId}`,
    );
    const counts = await this.subscriptions.countByMonitorIds([monitorId]);
    return this.toItem(doc.toObject() as unknown as Record<string, unknown>, counts.get(monitorId) ?? 0);
  }

  /** Unofficial: clear subscriptions and flag; monitor stays on system user */
  async demote(id: string): Promise<OfficialMonitorAdminItem> {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('monitor_not_found');
    const doc = await this.monitorModel
      .findOne({ _id: new Types.ObjectId(id), isOfficial: true, deletedAt: null })
      .exec();
    if (!doc) throw new NotFoundException('monitor_not_found');

    const removed = await this.subscriptions.deleteAllForMonitor(id);
    doc.isOfficial = false;
    doc.pausedAt = null;
    doc.displayOrder = 0;
    await doc.save();

    this.logger.log(`event=official_monitor_demote id=${id} subscriptionsRemoved=${removed}`);
    return this.toItem(doc.toObject() as unknown as Record<string, unknown>, 0);
  }

  /**
   * One-click fill: use title/description as source, fill empty slots, and re-translate slots that do not match the target language (no persist).
   */
  async previewI18n(dto: AdminPreviewOfficialI18nDto): Promise<{
    titleI18n: MonitorTitleI18nMap;
    descriptionI18n: MonitorDescriptionI18nMap;
  }> {
    return this.completeOfficialCopyI18n({
      title: dto.title.trim().slice(0, 200),
      description: dto.description.trim().slice(0, 4000),
      titleI18n: dto.titleI18n,
      descriptionI18n: dto.descriptionI18n,
    });
  }

  /**
   * Fill official four-locale slots: seed source slot from title/description, machine-translate missing/wrong slots.
   * Only slots flagged missing/wrong; on failure clear slot for resolve fallback—no wrong-language copy.
   */
  private async completeOfficialCopyI18n(params: {
    title: string;
    description: string;
    titleI18n?: unknown;
    descriptionI18n?: unknown;
  }): Promise<{
    titleI18n: MonitorTitleI18nMap;
    descriptionI18n: MonitorDescriptionI18nMap;
  }> {
    const title = params.title;
    const description = params.description;
    const seeded = seedMonitorCopyI18n(title, description);
    const titleI18n: MonitorTitleI18nMap = {
      ...seeded.titleI18n,
      ...normalizeMonitorTitleI18n(params.titleI18n),
    };
    const descriptionI18n: MonitorDescriptionI18nMap = {
      ...seeded.descriptionI18n,
      ...normalizeMonitorDescriptionI18n(params.descriptionI18n),
    };

    const sourceTitle =
      titleI18n.en ||
      titleI18n['zh-CN'] ||
      titleI18n.ja ||
      titleI18n.ko ||
      title;
    const sourceDescription =
      descriptionI18n.en ||
      descriptionI18n['zh-CN'] ||
      descriptionI18n.ja ||
      descriptionI18n.ko ||
      description;
    const sourceTitleLocale = detectTextLocale(sourceTitle);
    const sourceDescriptionLocale = detectTextLocale(sourceDescription);

    const jobs: Array<Promise<void>> = [];
    for (const locale of SUPPORTED_LOCALES) {
      if (sourceTitle && copySlotNeedsTranslation(titleI18n[locale], locale, sourceTitleLocale)) {
        jobs.push(
          this.fillOfficialCopySlot({
            locale,
            source: sourceTitle,
            sourceLocale: sourceTitleLocale,
            maxLen: 200,
            kind: 'title',
            apply: (text) => {
              titleI18n[locale] = text;
            },
            clear: () => {
              delete titleI18n[locale];
            },
          }),
        );
      }
      if (
        sourceDescription &&
        copySlotNeedsTranslation(descriptionI18n[locale], locale, sourceDescriptionLocale)
      ) {
        jobs.push(
          this.fillOfficialCopySlot({
            locale,
            source: sourceDescription,
            sourceLocale: sourceDescriptionLocale,
            maxLen: 4000,
            kind: 'desc',
            apply: (text) => {
              descriptionI18n[locale] = text;
            },
            clear: () => {
              delete descriptionI18n[locale];
            },
          }),
        );
      }
    }
    if (jobs.length) await Promise.all(jobs);

    return {
      titleI18n: normalizeMonitorTitleI18n(titleI18n),
      descriptionI18n: normalizeMonitorDescriptionI18n(descriptionI18n),
    };
  }

  private async fillOfficialCopySlot(params: {
    locale: SupportedLocale;
    source: string;
    sourceLocale: SupportedLocale;
    maxLen: number;
    kind: 'title' | 'desc';
    apply: (text: string) => void;
    clear: () => void;
  }): Promise<void> {
    try {
      const out = await this.translations.translatePlainText(params.source, params.locale, {
        invocationContext: 'api',
      });
      const text = out.text.trim();
      // Echo guard: identical source/translation (service passthrough) is not success;
      // JA from zh-CN must include kana; Han-only likely leaked Chinese.
      const isEcho = params.locale !== params.sourceLocale && text === params.source.trim();
      const jaFromZhNoKana =
        params.locale === 'ja' &&
        params.sourceLocale === 'zh-CN' &&
        !/[぀-ヿ]/.test(text);
      if (text && !isEcho && !jaFromZhNoKana && textLooksLikeLocale(text, params.locale)) {
        params.apply(text.slice(0, params.maxLen));
        return;
      }
      if (params.locale !== params.sourceLocale) params.clear();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `event=official_preview_${params.kind}_i18n_fail locale=${params.locale} err=${msg}`,
      );
      if (params.locale !== params.sourceLocale) params.clear();
    }
  }

  /**
   * Backfill: walk all official monitors, fill missing/wrong-language copy slots and persist.
   * A single slot failure clears that slot for resolve fallback only; does not abort the batch.
   */
  async backfillI18n(): Promise<{ scanned: number; updated: number; unchanged: number }> {
    const rows = await this.monitorModel
      .find({ isOfficial: true, deletedAt: null })
      .select({ _id: 1, title: 1, description: 1, titleI18n: 1, descriptionI18n: 1 })
      .lean()
      .exec();
    let updated = 0;
    for (const row of rows) {
      const completed = await this.completeOfficialCopyI18n({
        title: String(row.title ?? ''),
        description: String(row.description ?? ''),
        titleI18n: row.titleI18n,
        descriptionI18n: row.descriptionI18n,
      });
      const beforeTitle = normalizeMonitorTitleI18n(row.titleI18n);
      const beforeDesc = normalizeMonitorDescriptionI18n(row.descriptionI18n);
      if (
        JSON.stringify(beforeTitle) === JSON.stringify(completed.titleI18n) &&
        JSON.stringify(beforeDesc) === JSON.stringify(completed.descriptionI18n)
      ) {
        continue;
      }
      await this.monitorModel.updateOne(
        { _id: row._id },
        {
          $set: {
            titleI18n: completed.titleI18n,
            descriptionI18n: completed.descriptionI18n,
            title: pickCanonicalTitle(completed.titleI18n, String(row.title ?? '')),
            description: pickCanonicalDescription(
              completed.descriptionI18n,
              String(row.description ?? ''),
            ),
          },
        },
      );
      updated += 1;
    }
    this.logger.log(
      `event=official_monitor_backfill_i18n scanned=${rows.length} updated=${updated}`,
    );
    return { scanned: rows.length, updated, unchanged: rows.length - updated };
  }

  async patch(id: string, dto: AdminPatchOfficialMonitorDto): Promise<OfficialMonitorAdminItem> {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('monitor_not_found');
    const doc = await this.monitorModel
      .findOne({ _id: new Types.ObjectId(id), isOfficial: true, deletedAt: null })
      .exec();
    if (!doc) throw new NotFoundException('monitor_not_found');

    if (dto.paused === true) {
      doc.pausedAt = new Date();
    } else if (dto.paused === false) {
      doc.pausedAt = null;
    }
    if (dto.titleI18n != null) {
      doc.titleI18n = normalizeMonitorTitleI18n(dto.titleI18n) as never;
    }
    if (dto.descriptionI18n != null) {
      doc.descriptionI18n = normalizeMonitorDescriptionI18n(dto.descriptionI18n) as never;
    }
    if (dto.titleI18n != null || dto.descriptionI18n != null) {
      // Auto-fill missing locale slots before save; single failure clears slot only—do not block save.
      const completed = await this.completeOfficialCopyI18n({
        title: dto.title ?? String(doc.title ?? ''),
        description: dto.description ?? String(doc.description ?? ''),
        titleI18n: doc.titleI18n,
        descriptionI18n: doc.descriptionI18n,
      });
      doc.titleI18n = completed.titleI18n as never;
      doc.descriptionI18n = completed.descriptionI18n as never;
      const titleI18n = completed.titleI18n;
      const descriptionI18n = completed.descriptionI18n;
      if (!hasOfficialZhCnCopy(titleI18n, descriptionI18n)) {
        throw new BadRequestException('official_zh_cn_copy_required');
      }
      if (dto.title == null) {
        doc.title = pickCanonicalTitle(titleI18n, String(doc.title ?? ''));
      }
      if (dto.description == null) {
        doc.description = pickCanonicalDescription(
          descriptionI18n,
          String(doc.description ?? ''),
        );
      }
    }
    if (dto.title != null && dto.title.trim()) {
      doc.title = dto.title.trim().slice(0, 200);
    }
    if (dto.description != null && dto.description.trim()) {
      doc.description = dto.description.trim().slice(0, 4000);
    }
    if (dto.displayOrder != null) {
      doc.displayOrder = dto.displayOrder;
    }
    if (dto.publicCategory != null) {
      doc.publicCategory = dto.publicCategory;
    }
    if (dto.coverImageUrl != null) {
      const cover = dto.coverImageUrl.trim().slice(0, 2048);
      if (cover && !/^https:\/\//i.test(cover)) {
        throw new BadRequestException('invalid_cover_image_url');
      }
      doc.coverImageUrl = cover;
    }

    await doc.save();

    const counts = await this.subscriptions.countByMonitorIds([id]);
    return this.toItem(
      doc.toObject() as unknown as Record<string, unknown>,
      counts.get(id) ?? 0,
    );
  }
}
