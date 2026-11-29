import { http, toUser, toUserDetail } from '@/shared/api/http';
import type {
  AdminUser,
  AdminUserDetail,
  AdminUserListResponse,
} from '@/shared/types';
import type { UserRole } from '@/shared/constants';

export async function listUsers(params: {
  page: number;
  pageSize: number;
  search?: string;
  role?: string;
  isActive?: boolean;
}): Promise<AdminUserListResponse> {
  const q = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
  });
  if (params.search?.trim()) q.set('search', params.search.trim());
  if (params.role) q.set('role', params.role);
  if (typeof params.isActive === 'boolean') q.set('isActive', String(params.isActive));
  const { data } = await http.get<{
    items: Record<string, unknown>[];
    total: number;
    page: number;
    pageSize: number;
  }>(`/admin/users?${q}`);
  return {
    ...data,
    items: data.items.map((row) => toUser(row)),
  };
}

export async function getUser(userId: string): Promise<AdminUserDetail> {
  const { data } = await http.get<Record<string, unknown>>(`/admin/users/${userId}`);
  return toUserDetail(data);
}

export async function createUser(body: {
  email: string;
  password: string;
  role: UserRole;
  username?: string;
}): Promise<AdminUser> {
  const { data } = await http.post<Record<string, unknown>>('/admin/users', body);
  return toUser(data);
}

export async function setUserActive(userId: string, isActive: boolean): Promise<void> {
  await http.patch(`/admin/users/${userId}/active`, { isActive });
}

export async function setUserRole(userId: string, role: UserRole): Promise<void> {
  await http.patch(`/admin/users/${userId}/role`, { role });
}

export async function resetUserPassword(userId: string, newPassword: string): Promise<void> {
  await http.post(`/admin/users/${userId}/reset-password`, { newPassword });
}

export async function impersonateUser(userId: string): Promise<{
  code: string;
  expiresInSec: number;
  tokenExpiresInSec: number;
  webUrl: string;
}> {
  const { data } = await http.post<{
    code: string;
    expiresInSec: number;
    tokenExpiresInSec: number;
    webUrl: string;
  }>(`/admin/users/${userId}/impersonate`);
  return data;
}
