import {
  DEVICE_CHANNELS,
  DEVICE_PLATFORMS,
  isDeviceChannel,
  isDevicePlatform,
  userNotificationRoom,
} from './device.constants';

describe('device.constants', () => {
  it('exposes fixed platform and channel enums', () => {
    expect(DEVICE_PLATFORMS).toEqual(['ios', 'android', 'macos', 'windows', 'web']);
    expect(DEVICE_CHANNELS).toEqual(['fcm', 'apns', 'desktop_ws', 'web_ws']);
  });

  it('validates platform and channel values', () => {
    expect(isDevicePlatform('macos')).toBe(true);
    expect(isDevicePlatform('linux')).toBe(false);
    expect(isDevicePlatform(undefined)).toBe(false);

    expect(isDeviceChannel('desktop_ws')).toBe(true);
    expect(isDeviceChannel('apns')).toBe(true);
    expect(isDeviceChannel(null)).toBe(false);
  });

  it('builds a stable per-user notification room name', () => {
    expect(userNotificationRoom('65ecf')).toBe('user:65ecf');
  });
});
