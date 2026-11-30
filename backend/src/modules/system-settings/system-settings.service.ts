import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  DEFAULT_PLATFORM_SETTINGS,
  normalizePlatformSettings,
  SYSTEM_SETTINGS_KEY,
  toResolvedClusterParams,
} from './system-settings.defaults';
import type { PatchSystemSettingsDto } from './dto/patch-system-settings.dto';
import {
  SystemSettings,
  SystemSettingsDocument,
} from './schemas/system-settings.schema';
import type {
  PlatformSettings,
  ResolvedClusterParams,
  SystemSettingsAdminView,
} from './system-settings.types';

const CACHE_TTL_MS = 10_000;

@Injectable()
export class SystemSettingsService implements OnModuleInit {
  private cache: PlatformSettings = DEFAULT_PLATFORM_SETTINGS;
  private cacheVersion = 0;
  private lastLoadedAt = 0;

  constructor(
    @InjectModel(SystemSettings.name)
    private readonly settingsModel: Model<SystemSettingsDocument>,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.ensureDocument();
    await this.reload(true);
  }

  private async ensureDocument(): Promise<void> {
    const n = await this.settingsModel.countDocuments({ key: SYSTEM_SETTINGS_KEY }).exec();
    if (n > 0) return;
    await this.settingsModel.create({
      key: SYSTEM_SETTINGS_KEY,
      version: 1,
      settings: DEFAULT_PLATFORM_SETTINGS,
    });
  }

  private async reload(force = false): Promise<void> {
    const now = Date.now();
    if (!force && now - this.lastLoadedAt < CACHE_TTL_MS) return;

    const doc = await this.settingsModel.findOne({ key: SYSTEM_SETTINGS_KEY }).lean().exec();
    if (!doc) {
      this.cache = DEFAULT_PLATFORM_SETTINGS;
      this.cacheVersion = 0;
      this.lastLoadedAt = now;
      return;
    }
    this.cache = normalizePlatformSettings(doc.settings as Partial<PlatformSettings>);
    this.cacheVersion = doc.version ?? 1;
    this.lastLoadedAt = now;
  }

  /** Hot-path sync read (loaded onModuleInit; stale cache still returned, async refresh) */
  getCached(): PlatformSettings {
    if (Date.now() - this.lastLoadedAt >= CACHE_TTL_MS) {
      void this.reload();
    }
    return this.cache;
  }

  async get(): Promise<PlatformSettings> {
    await this.reload();
    return this.cache;
  }

  async refreshCache(): Promise<void> {
    await this.reload(true);
  }

  getCachedVersion(): number {
    return this.cacheVersion;
  }

  async getForAdmin(): Promise<SystemSettingsAdminView> {
    await this.reload(true);
    const doc = await this.settingsModel.findOne({ key: SYSTEM_SETTINGS_KEY }).lean().exec();
    return {
      key: SYSTEM_SETTINGS_KEY,
      version: doc?.version ?? 1,
      settings: this.cache,
      updatedAt: (doc as { updatedAt?: Date } | null)?.updatedAt,
    };
  }

  async patch(dto: PatchSystemSettingsDto): Promise<SystemSettingsAdminView> {
    const current = await this.get();

    const merged: Partial<PlatformSettings> = {
      cluster: dto.cluster ? { ...current.cluster, ...dto.cluster } : undefined,
      monitor: dto.monitor ? { ...current.monitor, ...dto.monitor } : undefined,
      sourcePoll: dto.sourcePoll ? { ...current.sourcePoll, ...dto.sourcePoll } : undefined,
      app: dto.app ? { ...current.app, ...dto.app } : undefined,
      worker: dto.worker
        ? {
            ...current.worker,
            ...(dto.worker.queues
              ? { queues: { ...current.worker.queues, ...dto.worker.queues } }
              : {}),
            ...(dto.worker.ticks
              ? { ticks: { ...current.worker.ticks, ...dto.worker.ticks } }
              : {}),
            ...(dto.worker.crons
              ? { crons: { ...current.worker.crons, ...dto.worker.crons } }
              : {}),
            ...(dto.worker.coverageHealthEnabled !== undefined
              ? { coverageHealthEnabled: dto.worker.coverageHealthEnabled }
              : {}),
          }
        : undefined,
    };

    const hasPatch =
      dto.cluster || dto.monitor || dto.sourcePoll || dto.app || dto.worker;

    if (!hasPatch) {
      return this.getForAdmin();
    }

    const next = normalizePlatformSettings({
      cluster: merged.cluster ?? current.cluster,
      monitor: merged.monitor ?? current.monitor,
      sourcePoll: merged.sourcePoll ?? current.sourcePoll,
      app: merged.app ?? current.app,
      worker: merged.worker ?? current.worker,
    });

    const doc = await this.settingsModel
      .findOneAndUpdate(
        { key: SYSTEM_SETTINGS_KEY },
        { $set: { settings: next }, $inc: { version: 1 } },
        { new: true, upsert: true },
      )
      .lean()
      .exec();

    this.cache = next;
    this.cacheVersion = doc?.version ?? this.cacheVersion + 1;
    this.lastLoadedAt = Date.now();

    return {
      key: SYSTEM_SETTINGS_KEY,
      version: this.cacheVersion,
      settings: this.cache,
      updatedAt: (doc as { updatedAt?: Date } | null)?.updatedAt,
    };
  }

  getResolvedClusterParams(): ResolvedClusterParams {
    return toResolvedClusterParams(this.getCached());
  }
}
