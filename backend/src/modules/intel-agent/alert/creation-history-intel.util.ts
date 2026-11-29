import { toEpochMs } from '../../feed-items/item-age.util';
import type { AlertNotificationMode } from './schemas/monitor-alert.schema';

export type CreationHistoryIntelSkipReason =
  | 'baseline_pending'
  | 'pre_seed_corpus'
  | 'already_baseline_evidence';

/**
 * 创建基线拥有历史成稿权：激活后的降级 historical / 已进基线证据的条目不再二次写卡。
 * 显式 requested=historical_backfill（改 scope / 加绑源 reindex catch-up）仍放行。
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
  // 显式历史补跑（改 scope / 加绑源 reindex catch-up）放行
  if (requested === 'historical_backfill') {
    return { skip: false };
  }

  const baselineStatus = String(params.baselineStatus ?? '').trim();
  // 基线整理/首次社交追赶中：拦住会被写成 historical 的旧稿，避免与基线抢写；纯 realtime 新稿仍放行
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
