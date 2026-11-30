import {
  ALERT_REALTIME_MAX_AGE_HOURS,
  isOlderThanHours,
  toEpochMs,
} from '../../feed-items/item-age.util';
import type { AlertNotificationMode } from './schemas/monitor-alert.schema';

const DAY_PRECISION_PRE_MONITOR_MARGIN_MS = 36 * 3600_000;

/**
 * 解析告警通知模式。
 * - 请求已是 historical_backfill → 保持
 * - 条目入库时间早于监控创建时间 → 降为 historical_backfill（冷启动/reindex catch-up 不得推送）
 * - 冷启动未完成（pending / catching_up）期间，发布时间早于监控创建时间的旧稿 → 降为 historical_backfill（交由基线统一成稿，不乱推；day 精度留 36h 跨时区同日余量）
 * - publishedAt 早于 now − 72h → 降为 historical_backfill（搜索兜底把旧闻当新入库）
 * - 否则沿用请求模式（缺省 realtime；监控就绪后允许 72h 内延迟上网的公告正常提醒）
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
