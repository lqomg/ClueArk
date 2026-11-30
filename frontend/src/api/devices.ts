import { http } from './http';

export type DevicePlatform = 'ios' | 'android' | 'macos' | 'windows' | 'web';
export type DeviceChannel = 'fcm' | 'apns' | 'desktop_ws' | 'web_ws';

export interface RegisterDevicePayload {
  deviceId: string;
  platform: DevicePlatform;
  channel: DeviceChannel;
  token?: string;
  notificationEnabled?: boolean;
  appVersion?: string;
  osVersion?: string;
}

export interface RegisterDeviceResponse {
  deviceId: string;
  platform: DevicePlatform;
  channel: DeviceChannel;
  enabled: boolean;
  notificationEnabled: boolean;
}

export async function registerDevice(payload: RegisterDevicePayload): Promise<RegisterDeviceResponse> {
  const { data } = await http.post<RegisterDeviceResponse>('/devices/register', payload);
  return data;
}

export async function heartbeatDevice(deviceId: string): Promise<void> {
  await http.post(`/devices/${encodeURIComponent(deviceId)}/heartbeat`);
}
