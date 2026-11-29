import i18n from '@/i18n';

const DASH = '—';

export function asSummaryRecord(
  summary: unknown,
): Record<string, unknown> | null {
  if (!summary || typeof summary !== 'object' || Array.isArray(summary)) return null;
  return summary as Record<string, unknown>;
}

export function previewStr(
  preview: Record<string, unknown> | null | undefined,
  key: string,
): string | null {
  if (!preview) return null;
  const v = preview[key];
  if (typeof v === 'string' && v.trim()) return v.trim();
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return null;
}

function num(s: Record<string, unknown>, key: string): number | null {
  const v = s[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

export function formatPushResult(summary: unknown): string {
  const s = asSummaryRecord(summary);
  if (!s) return DASH;
  if (s.skipped === true) {
    const reason = typeof s.reason === 'string' && s.reason.trim() ? s.reason.trim() : 'skipped';
    return i18n.t('jobs.result.skipped', { reason });
  }
  const sentCount = num(s, 'sentCount');
  const failedCount = num(s, 'failedCount');
  const fcm = num(s, 'fcmSentCount');
  const apns = num(s, 'apnsSentCount');
  if (sentCount == null && failedCount == null) {
    if (s.sent === true) return i18n.t('jobs.result.sent');
    if (s.sent === false) return i18n.t('jobs.result.notSent');
    return DASH;
  }
  const parts = [
    i18n.t('jobs.result.success', { count: sentCount ?? 0 }),
    i18n.t('jobs.result.failed', { count: failedCount ?? 0 }),
  ];
  if (fcm != null || apns != null) {
    parts.push(`FCM ${fcm ?? 0}`, `APNs ${apns ?? 0}`);
  }
  return parts.join(' · ');
}

export function formatUpserted(summary: unknown): string {
  const s = asSummaryRecord(summary);
  if (!s) return DASH;
  const n = num(s, 'upserted');
  return n == null ? DASH : String(n);
}

export function formatRematch(summary: unknown): string {
  const s = asSummaryRecord(summary);
  if (!s) return DASH;
  const bits: string[] = [];
  if (typeof s.backfill === 'boolean') bits.push(s.backfill ? i18n.t('jobs.result.backfill') : i18n.t('jobs.result.noBackfill'));
  const c = num(s, 'rematchCandidates');
  const e = num(s, 'rematchEnqueued');
  if (c != null) bits.push(i18n.t('jobs.result.candidates', { count: c }));
  if (e != null) bits.push(i18n.t('jobs.result.enqueued', { count: e }));
  return bits.length ? bits.join(' · ') : DASH;
}

export function formatReindexBatch(summary: unknown): string {
  const s = asSummaryRecord(summary);
  if (!s) return DASH;
  const processed = num(s, 'processed');
  const failed = num(s, 'failed');
  const hasMore = s.hasMore === true;
  if (processed == null && failed == null) return DASH;
  const base = i18n.t('jobs.result.processedFailed', { processed: processed ?? 0, failed: failed ?? 0 });
  return hasMore ? `${base} · ${i18n.t('jobs.result.hasMore')}` : base;
}

export function formatNotificationMode(
  preview: Record<string, unknown> | null | undefined,
): string {
  const mode = previewStr(preview, 'notificationMode');
  if (!mode) return DASH;
  return i18n.t(`jobs.result.mode.${mode}`, { defaultValue: mode });
}

export function formatReindexWindow(
  preview: Record<string, unknown> | null | undefined,
): string {
  if (!preview) return DASH;
  const after = previewStr(preview, 'publishedAfter');
  const before = previewStr(preview, 'publishedBefore');
  const batch = previewStr(preview, 'batchLimit');
  const bits: string[] = [];
  if (after && before) bits.push(`${after} → ${before}`);
  else if (after) bits.push(i18n.t('jobs.result.since', { value: after }));
  else if (before) bits.push(i18n.t('jobs.result.until', { value: before }));
  if (batch) bits.push(i18n.t('jobs.result.batch', { value: batch }));
  return bits.length ? bits.join(' · ') : DASH;
}

export function formatJsonPreview(summary: unknown, maxLen = 120): string {
  const s = asSummaryRecord(summary);
  if (!s) return DASH;
  try {
    const text = JSON.stringify(s);
    if (!text || text === '{}') return DASH;
    return text.length <= maxLen ? text : `${text.slice(0, maxLen)}…`;
  } catch {
    return DASH;
  }
}
