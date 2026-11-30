import type {
  CrawlSocialPayload,
  EnqueueInput,
  ProcessNewItemPayload,
  ItemReadyPayload,
  ReindexMonitorPayload,
  SourcePollPayload,
  SendPushPayload,
} from './job.types';

export function buildDedupeKey(input: EnqueueInput): string | null {
  if (input.dedupeKey?.trim()) return input.dedupeKey.trim();

  const p = input.payload as Record<string, unknown>;

  switch (input.type) {
    case 'source_poll': {
      const { sourceId } = p as SourcePollPayload;
      return sourceId ? `poll:${sourceId}` : null;
    }
    case 'crawl_social': {
      const { sourceId } = p as CrawlSocialPayload;
      return sourceId ? `crawl_social:${sourceId}` : null;
    }
    case 'process_new_item': {
      const { feedItemId } = p as ProcessNewItemPayload;
      return feedItemId ? `item:${feedItemId}` : null;
    }
    case 'item_ready': {
      const { feedItemId } = p as ItemReadyPayload;
      return feedItemId ? `ready:${feedItemId}` : null;
    }
    case 'reindex_monitor': {
      const { monitorId, settleCatchup } = p as ReindexMonitorPayload;
      if (!monitorId) return null;
      return settleCatchup ? `reindex:catchup:${monitorId}` : `reindex:${monitorId}`;
    }
    case 'reindex_feed_embeddings': {
      const { publishedAfter, afterId } = p as import('./job.types').ReindexFeedEmbeddingsPayload;
      return `reindex_feed_emb:${publishedAfter ?? 'default'}:${afterId ?? 'start'}`;
    }
    case 'send_push': {
      const { notificationId } = p as SendPushPayload;
      return notificationId ? `push:${notificationId}` : null;
    }
    case 'send_email': {
      const { notificationId } = p as import('./job.types').SendEmailPayload;
      return notificationId ? `email:${notificationId}` : null;
    }
    case 'localize_developments': {
      const loc = p as import('./job.types').LocalizeDevelopmentsPayload;
      const locales = Array.isArray(loc.locales)
        ? loc.locales.map((x) => String(x).trim()).filter(Boolean)
        : [];
      const locale =
        locales.length > 0
          ? [...new Set(locales)].sort().join('+')
          : String(loc.locale ?? '').trim();
      const monitorId = String(loc.monitorId ?? '').trim();
      const ids = Array.isArray(loc.developmentIds)
        ? [...new Set(loc.developmentIds.map((id) => String(id).trim()).filter(Boolean))].sort()
        : [];
      const sourceHash = String(loc.sourceHash ?? '').trim().slice(0, 32);
      // Single: with sourceHash; body rewrite bypasses in-flight job dedupe
      if (ids.length === 1 && locale) {
        return sourceHash
          ? `localize:${ids[0]}:${locale}:${sourceHash}`
          : `localize:${ids[0]}:${locale}`;
      }
      // Multi: include id set so batches for same monitor+locale do not block each other
      if (ids.length > 1 && locale && monitorId) {
        return `localize:${monitorId}:${locale}:ids:${ids.join(',')}`;
      }
      return monitorId && locale ? `localize:${monitorId}:${locale}` : null;
    }
    case 'extract_evidence_image': {
      const { feedItemId } = p as import('./job.types').ExtractEvidenceImagePayload;
      return feedItemId ? `extract_evidence_image:${feedItemId}` : null;
    }
    case 'monitor_coverage_repair': {
      const { monitorId } = p as import('./job.types').MonitorCoverageRepairPayload;
      return monitorId ? `coverage_repair:${monitorId}` : null;
    }
    default:
      return null;
  }
}

export function extractIndexFields(
  _type: EnqueueInput['type'],
  payload: Record<string, unknown>,
): {
  sourceId?: string;
  monitorId?: string;
  feedItemId?: string;
} {
  const out: { sourceId?: string; monitorId?: string; feedItemId?: string } = {};
  if (typeof payload.sourceId === 'string') out.sourceId = payload.sourceId;
  if (typeof payload.monitorId === 'string') out.monitorId = payload.monitorId;
  if (typeof payload.feedItemId === 'string') out.feedItemId = payload.feedItemId;
  return out;
}
