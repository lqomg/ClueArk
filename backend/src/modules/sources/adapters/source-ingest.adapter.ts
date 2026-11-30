import type { CrawlSocialPayload, SourcePollPayload } from '../../job-center/job.types';
import type { SourceConfig, SourceCrawlStateView } from '../source-config.types';
import type { SourceKind } from '../source-kind';
import type { SourceFormMeta } from './source-form.meta';

/** Minimal source shape used by enqueue / openUrl / patrol helpers. */
export type SourceAdapterView = {
  _id?: unknown;
  kind?: string | null;
  lastPolledAt?: Date | string | null;
  config?: SourceConfig | Record<string, unknown> | null;
  crawl?: SourceCrawlStateView | null;
};

export type SourceJobEnqueue =
  | { type: 'source_poll'; payload: SourcePollPayload }
  | { type: 'crawl_social'; payload: CrawlSocialPayload };

/**
 * In-process ingest adapter for one SourceKind.
 * Fingerprint formula lives here; duplicate conflict checks stay in SourcesService.
 */
export interface SourceIngestAdapter {
  readonly kind: SourceKind;
  readonly formMeta: SourceFormMeta;

  /** Validate/normalize static config from API or import. Throws on invalid input. */
  parseConfig(raw: Record<string, unknown>): SourceConfig;

  buildFingerprint(config: SourceConfig | Record<string, unknown>): string | null;

  openUrl(source: SourceAdapterView): string;

  lastSuccessAt(source: SourceAdapterView): Date | string | null | undefined;

  canEnqueue(source: SourceAdapterView): boolean;

  isIngestConfigured(): boolean;

  toJobEnqueue(source: SourceAdapterView): SourceJobEnqueue | null;

  ingest(payload: SourcePollPayload | CrawlSocialPayload): Promise<Record<string, unknown>>;
}

export const SOURCE_INGEST_ADAPTERS = Symbol('SOURCE_INGEST_ADAPTERS');
