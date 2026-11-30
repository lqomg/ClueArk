import {
  ALERT_REALTIME_MAX_AGE_HOURS,
  isOlderThanHours,
  toEpochMs,
} from '../../feed-items/item-age.util';
import type { AlertNotificationMode } from './schemas/monitor-alert.schema';

const DAY_PRECISION_PRE_MONITOR_MARGIN_MS = 36 * 3600_000;

/**
 * Resolve alert notification mode.
 * - Request is already historical_backfill → keep
 * - Item ingested before monitor was created → downgrade to historical_backfill (cold start / reindex catch-up must not push)
 * - During incomplete cold start (pending / catching_up), old drafts published before monitor creation → historical_backfill (unified baseline drafting, no stray pushes; day precision allows 36h cross-timezone same-day margin)
 * - publishedAt before now − 72h → historical_backfill (search fallback treats old news as newly ingested)
 * - Otherwise use request mode (default realtime; after monitor is ready, allow normal alerts for announcements that went online within 72h)
 */
export function resolveEffectiveAlertNotificationMode(params: {
  requestedMode?: AlertNotificationMode | null;
  itemIngestedAt?: Date | string | number | null;
  monitorCreatedAt?: Date | string | number | null;
  itemPublishedAt?: Date | string | number | null;
  itemTimePrecision?: 'instant' | 'day' | string | null;
  baselineStatus?: string | null;
  now?: Date | string | number | null;
  realtimeMaxAgeHours?: number;
}): AlertNotificationMode {
  const requested = params.requestedMode === 'historical_backfill' ? 'historical_backfill' : 'realtime';
  if (requested === 'historical_backfill') return 'historical_backfill';

  const itemMs = toEpochMs(params.itemIngestedAt);
  const monitorMs = toEpochMs(params.monitorCreatedAt);
  if (itemMs != null && monitorMs != null && itemMs < monitorMs) {
    return 'historical_backfill';
  }

  const publishedMs = toEpochMs(params.itemPublishedAt);
  const bs = String(params.baselineStatus ?? '').trim();
  const inColdStart = bs === 'pending' || bs === 'catching_up';
  if (inColdStart && publishedMs != null && monitorMs != null) {
    if (params.itemTimePrecision === 'day') {
      if (publishedMs + DAY_PRECISION_PRE_MONITOR_MARGIN_MS < monitorMs) {
        return 'historical_backfill';
      }
    } else if (publishedMs < monitorMs) {
      return 'historical_backfill';
    }
  }

  if (publishedMs != null) {
    const nowMs = toEpochMs(params.now) ?? Date.now();
    const hours = params.realtimeMaxAgeHours ?? ALERT_REALTIME_MAX_AGE_HOURS;
    if (isOlderThanHours(params.itemPublishedAt, new Date(nowMs), hours)) {
      return 'historical_backfill';
    }
  }
  return 'realtime';
}
