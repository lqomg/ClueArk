import { BadRequestException, Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { FeedIngestService } from '../../feed-items/feed-ingest.service';
import type { CrawlSocialPayload, SourcePollPayload } from '../../job-center/job.types';
import { fingerprintUrlKey } from '../fingerprint.util';
import type { SourceConfig, WebSourceConfig } from '../source-config.types';
import { SOURCE_KIND } from '../source-kind';
import { SOURCE_WEB_MODES, type SourceWebMode } from '../source-web';
import type { SourceFormMeta } from './source-form.meta';
import type {
  SourceAdapterView,
  SourceIngestAdapter,
  SourceJobEnqueue,
} from './source-ingest.adapter';
import { sourceLastSuccessRaw } from './source-last-success.util';

@Injectable()
export class WebSourceAdapter implements SourceIngestAdapter {
  readonly kind = SOURCE_KIND.WEB;
  readonly formMeta: SourceFormMeta = {
    kind: SOURCE_KIND.WEB,
    labelKey: 'sources.form.kindWeb',
    jobType: 'source_poll',
    requiresExternalConfig: false,
  };

  constructor(private readonly feedIngest: FeedIngestService) {}

  parseConfig(raw: Record<string, unknown>): WebSourceConfig {
    const url = String(raw.url ?? '').trim();
    if (url.length < 8) throw new BadRequestException('web_url_required');
    const modeRaw = String(raw.mode ?? 'list').trim();
    const mode = (SOURCE_WEB_MODES as readonly string[]).includes(modeRaw)
      ? (modeRaw as SourceWebMode)
      : 'list';
    const str = (k: string) => String(raw[k] ?? '').trim();
    const patterns = (k: string) =>
      Array.isArray(raw[k])
        ? (raw[k] as unknown[]).map((x) => String(x).trim()).filter(Boolean).slice(0, 50)
        : [];
    return {
      url,
      mode,
      listItemSelector: str('listItemSelector'),
      linkSelector: str('linkSelector'),
      titleSelector: str('titleSelector'),
      summarySelector: str('summarySelector'),
      publishedAtSelector: str('publishedAtSelector'),
      includePatterns: patterns('includePatterns'),
      excludePatterns: patterns('excludePatterns'),
    };
  }

  buildFingerprint(config: SourceConfig | Record<string, unknown>): string | null {
    const url = String((config as WebSourceConfig).url ?? '').trim();
    const key = url ? fingerprintUrlKey(url) : null;
    return key ? `web|${key}` : null;
  }

  openUrl(source: SourceAdapterView): string {
    const cfg = (source.config ?? {}) as WebSourceConfig;
    return (cfg.url ?? '').trim();
  }

  lastSuccessAt(source: SourceAdapterView): Date | string | null | undefined {
    return sourceLastSuccessRaw(source);
  }

  canEnqueue(source: SourceAdapterView): boolean {
    const cfg = (source.config ?? {}) as WebSourceConfig;
    return Boolean(cfg.url?.trim());
  }

  isIngestConfigured(): boolean {
    return true;
  }

  toJobEnqueue(source: SourceAdapterView): SourceJobEnqueue | null {
    const cfg = (source.config ?? {}) as WebSourceConfig;
    if (!cfg.url?.trim() || source._id == null) return null;
    const mode = cfg.mode;
    return {
      type: 'source_poll',
      payload: {
        sourceId: String(source._id),
        kind: 'web',
        web: {
          url: cfg.url,
          ...(mode === 'list' || mode === 'sitemap' || mode === 'single_page' ? { mode } : {}),
          listItemSelector: cfg.listItemSelector,
          linkSelector: cfg.linkSelector,
          titleSelector: cfg.titleSelector,
          summarySelector: cfg.summarySelector,
          publishedAtSelector: cfg.publishedAtSelector,
          includePatterns: cfg.includePatterns,
          excludePatterns: cfg.excludePatterns,
        },
      },
    };
  }

  async ingest(payload: SourcePollPayload | CrawlSocialPayload): Promise<Record<string, unknown>> {
    const p = payload as SourcePollPayload;
    const sourceId = p.sourceId;
    let upserted = 0;
    if (p.kind === 'web' && p.web?.url) {
      upserted = await this.feedIngest.ingestOneWebSource(new Types.ObjectId(sourceId), p.web);
    }
    return { upserted, kind: SOURCE_KIND.WEB, sourceId };
  }
}
