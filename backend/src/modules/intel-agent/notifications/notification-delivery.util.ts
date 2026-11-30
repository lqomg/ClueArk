/** 允许入队 / 认领 send_push 的状态。`inbox` 是只进铃铛，补投不得捞起。 */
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
 * 永久失效 token：必须停用设备，禁止继续投递。
 * 注意：FCM 常回 `NotRegistered`（不是 Unregistered）；二者都要匹配。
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
