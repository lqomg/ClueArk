import {
  BadRequestException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import sharp from 'sharp';
import { LoggerService } from '../../logger';
import { OBJECT_STORAGE, type ObjectStorage } from '../../object-storage/object-storage.types';
import { Monitor, MonitorDocument } from '../schemas/monitor.schema';
import {
  buildMonitorCoverObjectKey,
  planMonitorCover,
} from './monitor-cover.seed';
import { buildMonitorCoverSvg } from './monitor-cover.svg';
import {
  MONITOR_COVER_UPLOAD_MAX_BYTES,
  buildMonitorCoverUploadKey,
  coverMimeForExt,
  sniffCoverExt,
} from './monitor-cover-upload.util';

export type GenerateMonitorCoverInput = {
  monitorId: string;
  title: string;
  entities?: string[];
};

@Injectable()
export class MonitorCoverService {
  private readonly logger: ReturnType<LoggerService['createLogger']>;

  constructor(
    @InjectModel(Monitor.name) private readonly monitorModel: Model<MonitorDocument>,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(MonitorCoverService.name);
  }

  /** Render PNG without upload; for tests and local debug */
  async renderPng(monitorId: string, title: string, entities: string[] = []): Promise<Buffer> {
    const plan = planMonitorCover(monitorId, title);
    const svg = buildMonitorCoverSvg(title, plan, entities);
    return sharp(Buffer.from(svg)).png().toBuffer();
  }

  /**
   * Generate cover synchronously and persist coverImageUrl.
   * Returns null when R2 disabled or render fails; does not block monitor create.
   */
  async generateAndPersist(
    monitorId: string,
    title: string,
    entities: string[] = [],
  ): Promise<string | null> {
    const id = String(monitorId ?? '').trim();
    const t = String(title ?? '').trim();
    if (!id || !Types.ObjectId.isValid(id) || !t) return null;
    if (!this.storage.isEnabled()) {
      this.logger.debug('skip cover: object storage disabled');
      return null;
    }

    try {
      const png = await this.renderPng(id, t, entities);
      const key = buildMonitorCoverObjectKey(png);
      await this.storage.put(key, png, 'image/png');
      const url = this.storage.publicUrl(key);
      await this.monitorModel
        .updateOne(
          { _id: new Types.ObjectId(id) },
          { $set: { coverImageUrl: url } },
        )
        .exec();
      return url;
    } catch (err) {
      this.logger.warn(
        `cover generate failed monitorId=${id}: ${err instanceof Error ? err.message : String(err)}`,
      );
      return null;
    }
  }

  /**
   * Ops upload custom cover to R2 (no DB write); caller patches coverImageUrl.
   */
  async uploadCoverBuffer(buffer: Buffer): Promise<{ coverKey: string; coverImageUrl: string }> {
    if (!this.storage.isEnabled()) {
      throw new ServiceUnavailableException('object_storage_unavailable');
    }
    if (!buffer?.length) throw new BadRequestException('file_required');
    if (buffer.length > MONITOR_COVER_UPLOAD_MAX_BYTES) {
      throw new BadRequestException('image_too_large');
    }
    const ext = sniffCoverExt(buffer);
    if (!ext) throw new BadRequestException('invalid_image_type');
    const coverKey = buildMonitorCoverUploadKey(buffer, ext);
    await this.storage.put(coverKey, buffer, coverMimeForExt(ext));
    return { coverKey, coverImageUrl: this.storage.publicUrl(coverKey) };
  }
}
