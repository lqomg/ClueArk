/** Delivery states eligible for send_push enqueue/claim. `inbox` is bell-only; retries must not pick it up. */
export const PUSH_RETRYABLE_DELIVERY_STATUSES = ['pending', 'failed'] as const;

export const INBOX_ONLY_DELIVERY_STATUS = 'inbox' as const;

export const PUSH_SENDING_LEASE_MS = 5 * 60_000;

export function resolvePushDeliveryStatus(
  sent: number,
  failed: number,
): 'delivered' | 'partial' | 'failed' {
  if (sent > 0 && failed > 0) return 'partial';
  if (sent > 0) return 'delivered';
  return 'failed';
}

/**
 * Permanently invalid tokens: deactivate device; do not keep delivering.
 * Note: FCM often returns `NotRegistered` (not Unregistered); match both.
 */
export function isPermanentPushTokenError(error: unknown): boolean {
  const message = String(error ?? '');
  return /NotRegistered|Unregistered|UNREGISTERED|registration-token-not-registered|not[_ ]?registered|INVALID_ARGUMENT|invalid[_ ]?token|BadDeviceToken|DeviceTokenNotForTopic|ExpiredToken/i.test(
    message,
  );
}

export function isTransientPushError(error: unknown): boolean {
  return !isPermanentPushTokenError(error);
}