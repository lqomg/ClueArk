import { http } from '@/shared/api/http';
import type { OfficialMonitorAdminItem } from '@/shared/types';

export async function listOfficialMonitors(): Promise<OfficialMonitorAdminItem[]> {
  const { data } = await http.get<OfficialMonitorAdminItem[]>('/admin/official-monitors');
  return data;
}

/** 一键补译（不落库） */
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

/** 存量补译：给全部官方专题补全缺失语言文案并落库 */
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

/** 将全站已有监控提升为官方（属主迁到系统用户，原用户自动订阅） */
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

/** 上传自定义封面到 R2（不落库；随后 patch coverImageUrl） */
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
