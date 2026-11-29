/**
 * 设备平台枚举：与 client 上报一致；后端做白名单校验，避免任意字符串入库。
 */
export const DEVICE_PLATFORMS = ['ios', 'android', 'macos', 'windows', 'web'] as const;
export type DevicePlatform = (typeof DEVICE_PLATFORMS)[number];

/**
 * 投递通道：
 * - fcm：Android 走 Firebase Admin SDK
 * - apns：iOS 直连 Apple APNs（不经过 Google FCM）
 * - desktop_ws：桌面端走 WebSocket 实时推送
 * - web_ws：Web 端走 WebSocket 实时推送（后续接入）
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
 * WebSocket room 命名约定：服务端只允许 socket 加入自己的 user room。
 */
export function userNotificationRoom(userId: string): string {
  return `user:${userId}`;
}
