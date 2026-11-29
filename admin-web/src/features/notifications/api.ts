import { http } from '@/shared/api/http';
import type {
  AdminAlertNotificationListResponse,
  AdminJobReplayPushResponse,
  AdminReplayRealtimeResponse,
} from '@/shared/types';

export type ListAlertNotificationsParams = {
  page?: number;
  pageSize?: number;
  hours?: number;
  q?: string;
  monitorId?: string;
  userId?: string;
  read?: 'read' | 'unread';
};

export async function listAlertNotifications(
  params: ListAlertNotificationsParams,
): Promise<AdminAlertNotificationListResponse> {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === '') return;
    q.set(k, String(v));
  });
  const { data } = await http.get<AdminAlertNotificationListResponse>(
    `/admin/notifications/alerts?${q.toString()}`,
  );
  return data;
}

export async function replayNotificationPush(
  notificationId: string,
): Promise<AdminJobReplayPushResponse> {
  const { data } = await http.post<AdminJobReplayPushResponse>(
    `/admin/notifications/${notificationId}/replay-push`,
    {},
  );
  return data;
}

export async function replayNotificationRealtime(
  notificationId: string,
): Promise<AdminReplayRealtimeResponse> {
  const { data } = await http.post<AdminReplayRealtimeResponse>(
    `/admin/notifications/${notificationId}/replay-realtime`,
    {},
  );
  return data;
}
