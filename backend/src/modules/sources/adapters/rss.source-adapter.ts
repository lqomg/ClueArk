import { BadRequestException, Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { FeedIngestService } from '../../feed-items/feed-ingest.service';
import type { CrawlSocialPayload, SourcePollPayload } from '../../job-center/job.types';
import { fingerprintUrlKey } from '../fingerprint.util';
import type { RssSourceConfig, SourceConfig } from '../source-config.types';
import { SOURCE_KIND } from '../source-kind';
import type { SourceFormMeta } from './source-form.meta';
import type {
  SourceAdapterView,
  SourceIngestAdapter,
  SourceJobEnqueue,
} from './source-ingest.adapter';
import { sourceLastSuccessRaw } from './source-last-success.util';

@Injectable()
export class RssSourceAdapter implements SourceIngestAdapter {
  readonly kind = SOURCE_KIND.RSS;
  readonly formMeta: SourceFormMeta = {
    kind: SOURCE_KIND.RSS,
    labelKey: 'sources.form.kindRss',
    jobType: 'source_poll',
    requiresExternalConfig: false,
  };

  constructor(private readonly feedIngest: FeedIngestService) {}

  parseConfig(raw: Record<string, unknown>): RssSourceConfig {
    const feedUrl = String(raw.feedUrl ?? '').trim();
    if (feedUrl.length < 8) throw new BadRequestException('rss_feed_url_required');
    const siteUrl = String(raw.siteUrl ?? '').trim();
    const titleHint = String(raw.titleHint ?? '').trim();
    return {
      feedUrl,
      ...(siteUrl ? { siteUrl } : {}),
      ...(titleHint ? { titleHint } : {}),
    };
  }

  buildFingerprint(config: SourceConfig | Record<string, unknown>): string | null {
    const feedUrl = String((config as RssSourceConfig).feedUrl ?? '').trim();
    const key = feedUrl ? fingerprintUrlKey(feedUrl) : null;
    return key ? `rss|${key}` : null;
  }

  openUrl(source: SourceAdapterView): string {
    const cfg = (source.config ?? {}) as RssSourceConfig;
    return (cfg.feedUrl || cfg.siteUrl || '').trim();
  }

  lastSuccessAt(source: SourceAdapterView): Date | string | null | undefined {
    return sourceLastSuccessRaw(source);
  }

  canEnqueue(source: SourceAdapterView): boolean {
    const cfg = (source.config ?? {}) as RssSourceConfig;
    return Boolean(cfg.feedUrl?.trim());
  }

  isIngestConfigured(): boolean {
    return true;
  }

  toJobEnqueue(source: SourceAdapterView): SourceJobEnqueue | null {
    const cfg = (source.config ?? {}) as RssSourceConfig;
    const feedUrl = cfg.feedUrl?.trim();
    if (!feedUrl || source._id == null) return null;
    return {
      type: 'source_poll',
      payload: {
        sourceId: String(source._id),
        kind: 'rss',
        feedUrl,
      },
    };
  }

  async ingest(payload: SourcePollPayload | CrawlSocialPayload): Promise<Record<string, unknown>> {
    const p = payload as SourcePollPayload;
    const sourceId = p.sourceId;
    let upserted = 0;
    if (p.kind === 'rss' && p.feedUrl) {
      upserted = await this.feedIngest.ingestOneSource(new Types.ObjectId(sourceId), p.feedUrl);
    }
    return { upserted, kind: SOURCE_KIND.RSS, sourceId };
  }
}
