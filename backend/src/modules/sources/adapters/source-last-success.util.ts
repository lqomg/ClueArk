import type { SourceAdapterView } from './source-ingest.adapter';

/** Prefer crawl.lastSuccessAt; RSS-like kinds may fall back to lastPolledAt. */
export function sourceLastSuccessRaw(
  source: SourceAdapterView,
): Date | string | null | undefined {
  return source.crawl?.lastSuccessAt ?? source.lastPolledAt;
}
