import { http } from '@/shared/api/http';
import type { OfficialMonitorAdminItem } from '@/shared/types';

export async function listOfficialMonitors(): Promise<OfficialMonitorAdminItem[]> {
  const { data } = await http.get<OfficialMonitorAdminItem[]>('/admin/official-monitors');
  return data;
}

/** One-shot retranslate preview (not persisted) */
export async function previewOfficialI18n(body: {
  title: string;
  description: string;
  titleI18n?: Record<string, string>;
  descriptionI18n?: Record<string, string>;
}): Promise<{
  titleI18n: Record<string, string>;
  descriptionI18n: Record<string, string>;
}> {
  const { data } = await http.post<{
    titleI18n: Record<string, string>;
    descriptionI18n: Record<string, string>;
  }>('/admin/official-monitors/preview-i18n', body);
  return data;
}

/** Backfill translation: fill missing locales for all official monitors and persist */
export async function backfillOfficialMonitorsI18n(): Promise<{
  scanned: number;
  updated: number;
  unchanged: number;
}> {
  const { data } = await http.post<{
    scanned: number;
    updated: number;
    unchanged: number;
  }>('/admin/official-monitors/backfill-i18n', {});
  return data;
}

/** Promote existing monitors site-wide to official (owner → system user; original users auto-subscribe) */
export async function promoteOfficialMonitor(body: {
  monitorId: string;
  publicCategory: string;
  titleI18n: Record<string, string>;
  descriptionI18n: Record<string, string>;
}): Promise<OfficialMonitorAdminItem> {
  const { data } = await http.post<OfficialMonitorAdminItem>(
    '/admin/official-monitors/promote',
    body,
  );
  return data;
}

export async function demoteOfficialMonitor(id: string): Promise<OfficialMonitorAdminItem> {
  const { data } = await http.post<OfficialMonitorAdminItem>(
    `/admin/official-monitors/${encodeURIComponent(id)}/demote`,
  );
  return data;
}

export async function patchOfficialMonitor(
  id: string,
  body: {
    paused?: boolean;
    titleI18n?: Record<string, string>;
    descriptionI18n?: Record<string, string>;
    title?: string;
    description?: string;
    displayOrder?: number;
    publicCategory?: string;
    coverImageUrl?: string;
  },
): Promise<OfficialMonitorAdminItem> {
  const { data } = await http.patch<OfficialMonitorAdminItem>(
    `/admin/official-monitors/${encodeURIComponent(id)}`,
    body,
  );
  return data;
}

/** Upload custom cover to R2 (not persisted until coverImageUrl is patched) */
export async function uploadOfficialMonitorCover(
  file: File,
): Promise<{ coverKey: string; coverImageUrl: string }> {
  const form = new FormData();
  form.append('file', file);
  const { data } = await http.post<{ coverKey: string; coverImageUrl: string }>(
    '/admin/official-monitors/cover',
    form,
  );
  return data;
}

export async function reorderOfficialMonitors(
  orderedIds: string[],
): Promise<OfficialMonitorAdminItem[]> {
  const { data } = await http.post<OfficialMonitorAdminItem[]>('/admin/official-monitors/reorder', {
    orderedIds,
  });
  return data;
}
