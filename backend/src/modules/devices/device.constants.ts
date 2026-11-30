/**
 * Device platform enum: matches client reports; backend whitelists to block arbitrary strings.
 */
export const DEVICE_PLATFORMS = ['ios', 'android', 'macos', 'windows', 'web'] as const;
export type DevicePlatform = (typeof DEVICE_PLATFORMS)[number];

/**
 * Delivery channels:
 * - fcm: Android via Firebase Admin SDK
 * - apns: iOS direct Apple APNs (not Google FCM)
 * - desktop_ws: desktop WebSocket push
 * - web_ws: web WebSocket push (future)
 */
export const DEVICE_CHANNELS = ['fcm', 'apns', 'desktop_ws', 'web_ws'] as const;
export type DeviceChannel = (typeof DEVICE_CHANNELS)[number];

export function isDevicePlatform(v: unknown): v is DevicePlatform {
  return typeof v === 'string' && (DEVICE_PLATFORMS as readonly string[]).includes(v);
}

export function isDeviceChannel(v: unknown): v is DeviceChannel {
  return typeof v === 'string' && (DEVICE_CHANNELS as readonly string[]).includes(v);
}

/**
 * WebSocket room naming: server only allows a socket to join its own user room.
 */
export function userNotificationRoom(userId: string): string {
  return `user:${userId}`;
}
