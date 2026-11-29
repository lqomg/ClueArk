import { http } from './http';
import type { NotificationItem } from '@/types/models';

export interface NotificationListResponse {
  items: NotificationItem[];
  total: number;
  page: number;
  pageSize: number;
}

export async function listNotifications(
  page = 1,
  pageSize = 20,
  opts?: { unreadOnly?: boolean },
): Promise<NotificationListResponse> {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('pageSize', String(pageSize));
  if (opts?.unreadOnly) params.set('unreadOnly', 'true');
  const { data } = await http.get<NotificationListResponse>(`/notifications?${params.toString()}`);
  return data;
}

export async function listUnreadNotifications(pageSize = 20): Promise<NotificationListResponse> {
  return listNotifications(1, pageSize, { unreadOnly: true });
}

export async function getNotificationUnreadCount(): Promise<number> {
  const { data } = await http.get<{ count: number }>('/notifications/unread-count');
  return data.count;
}

export async function getNotification(id: string): Promise<NotificationItem> {
  const { data } = await http.get<NotificationItem>(`/notifications/${encodeURIComponent(id)}`);
  return data;
}

export async function markNotificationRead(id: string): Promise<void> {
  await http.patch(`/notifications/${encodeURIComponent(id)}/read`);
}

export async function markAllNotificationsRead(): Promise<number> {
  const { data } = await http.patch<{ modified: number }>('/notifications/read-all');
  return data.modified;
}
