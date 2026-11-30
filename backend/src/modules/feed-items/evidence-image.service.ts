import { Inject, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { LoggerService } from '../logger';
import { OBJECT_STORAGE, type ObjectStorage } from '../object-storage/object-storage.types';
import { FeedItem, FeedItemDocument } from './schemas/feed-item.schema';
import { assertPublicHttpUrl } from './safe-http-url.util';
import {
  EVIDENCE_IMAGE_MAX_BYTES,
  buildEvidenceImageKey,
  evidenceImageMimeForExt,
  resolveEvidenceDisplayImageUrl,
  sniffEvidenceImageExt,
} from './evidence-image-key.util';

/** Soft-block sites (e.g. NPR) often timeout at 5s; verification scripts use 12s + browser UA for stable og:image. */
const FETCH_MS = 12_000;
const MAX_BYTES = 2 * 1024 * 1024;
/** Single extract: one retry after first failure (2 attempts total). */
const MAX_ATTEMPTS = 2;
const RETRY_DELAY_MS = 400;
const OG_RE = /<meta[^>]+property=["']og:image["'][^>]*content=["']([^"']+)["'][^>]*>/i;
const OG_RE_REV = /<meta[^>]+content=["']([^"']+)["'][^>]*property=["']og:image["'][^>]*>/i;
const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

@Injectable()
export class EvidenceImageService {
  private readonly logger: ReturnType<LoggerService['createLogger']>;

  constructor(
    @InjectModel(FeedItem.name) private readonly feedItemModel: Model<FeedItemDocument>,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(EvidenceImageService.name);
  }

  async extractForFeedItem(
    feedItemId: string,
  ): Promise<{ ok: boolean; imageUrl: string; imageKey: string; rehosted: boolean }> {
    const item = await this.feedItemModel
      .findById(feedItemId)
      .select({ link: 1, imageUrl: 1, imageKey: 1 })
      .lean()
      .exec();
    if (!item) return { ok: false, imageUrl: '', imageKey: '', rehosted: false };

    let imageUrl = String(item.imageUrl ?? '').trim();
    let imageKey = String(item.imageKey ?? '').trim();
    if (!imageUrl) {
      const pageUrl = String(item.link ?? '').trim();
      try {
        imageUrl = await this.fetchOgImageWithRetry(pageUrl);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        this.logger.debug(`event=evidence_image_fail feedItemId=${feedItemId} err=${msg.slice(0, 160)}`);
      }
      await this.feedItemModel.updateOne({ _id: item._id }, { $set: { imageUrl } }).exec();
    }

    let rehosted = false;
    if (imageUrl && !imageKey && this.storage.isEnabled()) {
      const key = await this.rehostExternalImage(imageUrl);
      if (key) {
        imageKey = key;
        rehosted = true;
        await this.feedItemModel.updateOne({ _id: item._id }, { $set: { imageKey } }).exec();
      }
    }

    const displayUrl = resolveEvidenceDisplayImageUrl(imageKey, imageUrl, (k) =>
      this.storage.publicUrl(k),
    );
    return { ok: Boolean(displayUrl), imageUrl: displayUrl, imageKey, rehosted };
  }

  private async rehostExternalImage(rawUrl: string): Promise<string | null> {
    const url = rawUrl.trim();
    if (!url) return null;
    try {
      await assertPublicHttpUrl(url);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), FETCH_MS);
      let buffer: Buffer;
      try {
        const res = await fetch(url, {
          method: 'GET',
          redirect: 'follow',
          signal: controller.signal,
          headers: {
            'user-agent': CHROME_UA,
            accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
          },
        });
        if (!res.ok) return null;
        const lenHeader = Number(res.headers.get('content-length') ?? 0);
        if (lenHeader > EVIDENCE_IMAGE_MAX_BYTES) return null;
        buffer = await readCapped(res, EVIDENCE_IMAGE_MAX_BYTES + 1);
        if (buffer.length > EVIDENCE_IMAGE_MAX_BYTES) return null;
      } finally {
        clearTimeout(timer);
      }
      const ext = sniffEvidenceImageExt(buffer);
      if (!ext) return null;
      const key = buildEvidenceImageKey(buffer, ext);
      await this.storage.put(key, buffer, evidenceImageMimeForExt(ext));
      return key;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.debug(`event=evidence_image_rehost_fail err=${msg.slice(0, 160)}`);
      return null;
    }
  }

  private async fetchOgImageWithRetry(pageUrl: string): Promise<string> {
    let lastErr: unknown;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        const imageUrl = await this.fetchOgImage(pageUrl);
        if (imageUrl) return imageUrl;
      } catch (e) {
        lastErr = e;
        const msg = e instanceof Error ? e.message : String(e);
        this.logger.debug(
          `event=evidence_image_attempt_fail attempt=${attempt}/${MAX_ATTEMPTS} err=${msg.slice(0, 120)}`,
        );
      }
      if (attempt < MAX_ATTEMPTS) {
        await sleep(RETRY_DELAY_MS);
      }
    }
    if (lastErr) throw lastErr;
    return '';
  }

  private async fetchOgImage(pageUrl: string): Promise<string> {
    const parsed = await assertPublicHttpUrl(pageUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_MS);
    try {
      const res = await fetch(parsed.toString(), {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'user-agent': CHROME_UA,
          accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
          'accept-language': 'en-US,en;q=0.9',
        },
      });
      if (!res.ok) return '';
      const buf = await readCapped(res, MAX_BYTES);
      const html = buf.toString('utf8');
      const headEnd = html.search(/<\/head>/i);
      const head = headEnd >= 0 ? html.slice(0, headEnd) : html.slice(0, 80_000);
      const m = OG_RE.exec(head) ?? OG_RE_REV.exec(head);
      const raw = m?.[1]?.trim() ?? '';
      if (!raw) return '';
      const abs = new URL(raw, parsed).toString();
      await assertPublicHttpUrl(abs);
      return abs.slice(0, 2048);
    } finally {
      clearTimeout(timer);
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readCapped(res: Response, max: number): Promise<Buffer> {
  if (!res.body) {
    const ab = await res.arrayBuffer();
    return Buffer.from(ab).subarray(0, max);
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > max) {
      chunks.push(value.subarray(0, Math.max(0, value.byteLength - (total - max))));
      try {
        await reader.cancel();
      } catch {
        /* ignore */
      }
      break;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c)));
}
