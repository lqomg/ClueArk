import { http } from '@/shared/api/http';
import type { PlatformSettings, SystemSettingsView } from '@/shared/types';

export async function getSystemSettings(): Promise<SystemSettingsView> {
  const { data } = await http.get<SystemSettingsView>('/admin/system-settings');
  return data;
}

export async function patchSystemSettings(
  body: Partial<PlatformSettings>,
): Promise<SystemSettingsView> {
  const { data } = await http.patch<SystemSettingsView>('/admin/system-settings', body);
  return data;
}