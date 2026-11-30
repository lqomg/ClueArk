import { toEpochMs } from '../../feed-items/item-age.util';
import type { AlertNotificationMode } from './schemas/monitor-alert.schema';

export type CreationHistoryIntelSkipReason =
  | 'baseline_pending'
  | 'pre_seed_corpus'
  | 'already_baseline_evidence';

/**
 * Create baseline owns historical drafting rights: after activation, downgraded historical / baseline-evidence items are not written to cards again.
 * Explicit requested=historical_backfill (scope change / rebind reindex catch-up) is still allowed.
 */
export function resolveCreationHistoryIntelSkip(params: {
  requestedMode?: AlertNotificationMode | null;
  effectiveMode: AlertNotificationMode;
  baselineStatus?: string | null;
  historySeededAt?: Date | string | number | null;
  itemIngestedAt?: Date | string | number | null;
  evidenceAlreadyBound?: boolean;
}): { skip: boolean; reason?: CreationHistoryIntelSkipReason } {
  if (params.evidenceAlreadyBound) {
    return { skip: true, reason: 'already_baseline_evidence' };
  }

  const requested =
    params.requestedMode === 'historical_backfill' ? 'historical_backfill' : 'realtime';
  // Explicit historical backfill (scope change / rebind reindex catch-up) allowed
  if (requested === 'historical_backfill') {
    return { skip: false };
  }

  const baselineStatus = String(params.baselineStatus ?? '').trim();
  // During baseline consolidate / first social catch-up: block old drafts that would become historical to avoid racing baseline; pure realtime new drafts still allowed
  if (
    (baselineStatus === 'pending' || baselineStatus === 'catching_up') &&
    params.effectiveMode === 'historical_backfill'
  ) {
    return { skip: true, reason: 'baseline_pending' };
  }

  if (params.effectiveMode !== 'historical_backfill') {
    return { skip: false };
  }

  const seededMs = toEpochMs(params.historySeededAt);
  const ingestedMs = toEpochMs(params.itemIngestedAt);
  if (seededMs != null && ingestedMs != null && ingestedMs <= seededMs) {
    return { skip: true, reason: 'pre_seed_corpus' };
  }

  return { skip: false };
}
