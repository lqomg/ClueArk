import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { LoggerService } from '../logger/logger.service';
import type { ObjectStorage } from './object-storage.types';

/**
 * Cloudflare R2 (S3-compatible) object storage.
 * env: R2_ENDPOINT / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY / R2_BUCKET / R2_PUBLIC_BASE_URL
 * When incomplete, isEnabled() = false; writes return 503 without blocking app boot.
 */
@Injectable()
export class R2ObjectStorageService implements ObjectStorage {
  private readonly logger: LoggerService;
  private readonly client: S3Client | null = null;
  private readonly bucket: string = '';
  private readonly publicBaseUrl: string = '';

  constructor(loggerService: LoggerService) {
    this.logger = loggerService.createLogger('R2ObjectStorage');

    const endpoint = (process.env.R2_ENDPOINT ?? '').trim();
    const accessKeyId = (process.env.R2_ACCESS_KEY_ID ?? '').trim();
    const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY ?? '').trim();
    const bucket = (process.env.R2_BUCKET ?? '').trim();
    const publicBaseUrl = (process.env.R2_PUBLIC_BASE_URL ?? '').trim().replace(/\/+$/, '');

    if (!endpoint || !accessKeyId || !secretAccessKey || !bucket || !publicBaseUrl) {
      this.logger.warn('R2 对象存储未配置完整（R2_*），头像上传等功能不可用');
      return;
    }

    this.bucket = bucket;
    this.publicBaseUrl = publicBaseUrl;
    this.client = new S3Client({
      region: 'auto',
      endpoint,
      credentials: { accessKeyId, secretAccessKey },
    });
  }

  isEnabled(): boolean {
    return this.client !== null;
  }

  private requireClient(): S3Client {
    if (!this.client) throw new ServiceUnavailableException('object_storage_not_configured');
    return this.client;
  }

  async put(key: string, buffer: Buffer, contentType: string): Promise<void> {
    const client = this.requireClient();
    await client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType,
        // Content-hash key: immutable object, long cache OK
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    );
  }

  async delete(key: string): Promise<void> {
    const client = this.requireClient();
    await client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  publicUrl(key: string): string {
    return `${this.publicBaseUrl}/${key}`;
  }
}
