import { http } from '@/shared/api/http';
import type { AdminSource, AdminSourceListResponse, ResolvedSocialUser } from '@/shared/types';

/** Admin console full-source list fetch cap (source catalog expected < 10k) */
export const SOURCE_LIST_ALL_PAGE_SIZE = 10000;

export async function listSourcesPage(params: {
  page: number;
  pageSize: number;
  includeDisabled?: boolean;
  search?: string;
  kind?: string;
  socialPlatform?: string;
  enabled?: boolean;
  sortBy?: 'displayName' | 'updatedAt' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
}): Promise<AdminSourceListResponse> {
  const q = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
    includeDisabled: params.includeDisabled === false ? '0' : '1',
  });
  if (params.search?.trim()) q.set('search', params.search.trim());
  if (params.kind) q.set('kind', params.kind);
  if (params.socialPlatform) q.set('socialPlatform', params.socialPlatform);
  if (params.enabled === true) q.set('enabled', '1');
  if (params.enabled === false) q.set('enabled', '0');
  if (params.sortBy) q.set('sortBy', params.sortBy);
  if (params.sortOrder) q.set('sortOrder', params.sortOrder);
  const { data } = await http.get<AdminSourceListResponse>(`/admin/sources?${q}`);
  return data;
}

/** Single fetch when dropdowns need all ids/names */
export async function listAllSources(includeDisabled = true): Promise<AdminSource[]> {
  const res = await listSourcesPage({
    page: 1,
    pageSize: SOURCE_LIST_ALL_PAGE_SIZE,
    includeDisabled,
  });
  return res.items;
}

export async function getSource(id: string): Promise<AdminSource> {
  const { data } = await http.get<AdminSource>(`/admin/sources/${id}`);
  return data;
}

export async function createSource(body: Record<string, unknown>): Promise<AdminSource> {
  const { data } = await http.post<AdminSource>('/admin/sources', body);
  return data;
}

export async function updateSource(id: string, body: Record<string, unknown>): Promise<AdminSource> {
  const { data } = await http.patch<AdminSource>(`/admin/sources/${id}`, body);
  return data;
}

export async function deleteSource(id: string): Promise<void> {
  await http.delete(`/admin/sources/${id}`);
}

export async function batchDeleteSources(ids: string[]): Promise<{ deleted: number }> {
  const { data } = await http.post<{ deleted: number }>('/admin/sources/batch-delete', { ids });
  return data;
}

export async function batchUpdateSourcesEnabled(
  ids: string[],
  enabled: boolean,
): Promise<{ updated: number }> {
  const { data } = await http.post<{ updated: number }>('/admin/sources/batch-update-enabled', { ids, enabled });
  return data;
}

export async function exportSourcesJson(): Promise<unknown> {
  const { data } = await http.get<unknown>('/admin/sources/export/json');
  return data;
}

export interface SourceImportResult {
  created: number;
  updated: number;
  skippedDuplicate: number;
  failed: { index: number; reason: string }[];
}

export async function importSourcesJson(body: unknown): Promise<SourceImportResult> {
  const { data } = await http.post<SourceImportResult>('/admin/sources/import/json', body);
  return data;
}

export async function uploadSourceAvatar(file: File): Promise<{ avatarKey: string; avatarUrl: string }> {
  const form = new FormData();
  form.append('file', file);
  const { data } = await http.post<{ avatarKey: string; avatarUrl: string }>('/admin/sources/avatar', form);
  return data;
}

export async function resolveSocialUser(platform: string, screenName: string): Promise<ResolvedSocialUser> {
  const { data } = await http.post<ResolvedSocialUser>('/admin/sources/resolve-social-user', {
    platform,
    screenName,
  });
  return data;
}

export type ReindexSourceProfilesBody = {
  afterId?: string;
  batchLimit?: number;
  enabledOnly?: boolean;
};

export type ReindexSourceProfilesResponse = {
  processed: number;
  skipped: number;
  failed: number;
  nextAfterId: string | null;
  hasMore: boolean;
};

/** Batch rebuild source_profiles embeddings; client continues while hasMore */
export async function reindexSourceProfileEmbeddings(
  body: ReindexSourceProfilesBody = {},
): Promise<ReindexSourceProfilesResponse> {
  const { data } = await http.post<ReindexSourceProfilesResponse>(
    '/admin/sources/reindex-profile-embeddings',
    body,
  );
  return data;
}
