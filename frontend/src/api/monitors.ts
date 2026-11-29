import { http } from './http';
import type {
  Monitor,
  MonitorCreateStatus,
  MonitorNotifyPolicy,
  MonitorWithListMetrics,
  OfficialCatalogItem,
} from '@/types/models';

/** `query` 须含前导 `?`，如 `?recentHours=2160`；返回每条含内嵌 metrics 与 createStatus */
export async function listMonitors(query = ''): Promise<MonitorWithListMetrics[]> {
  const q = query || '?recentHours=2160';
  const { data } = await http.get<MonitorWithListMetrics[]>(`/monitors${q.startsWith('?') ? q : `?${q}`}`);
  return data;
}

/** 登录用户可见的官方专题目录（含是否已订阅） */
export async function listOfficialCatalog(): Promise<OfficialCatalogItem[]> {
  const { data } = await http.get<OfficialCatalogItem[]>('/monitors/official');
  return data;
}

export async function getMonitorCreateStatus(monitorId: string): Promise<MonitorCreateStatus> {
  const { data } = await http.get<MonitorCreateStatus>(
    `/monitors/${encodeURIComponent(monitorId)}/create-status`,
  );
  return data;
}

export async function getMonitor(id: string): Promise<Monitor> {
  const { data } = await http.get<Monitor>(`/monitors/${encodeURIComponent(id)}`);
  return data;
}

export async function patchMonitorEmailPreference(
  monitorId: string,
  emailOnDevelopmentUpdate: boolean,
): Promise<Monitor> {
  const { data } = await http.patch<Monitor>(
    `/monitors/${encodeURIComponent(monitorId)}/email-preference`,
    { emailOnDevelopmentUpdate },
  );
  return data;
}

export async function patchMonitorNotifyPolicy(
  monitorId: string,
  notifyPolicy: MonitorNotifyPolicy,
): Promise<Monitor> {
  const { data } = await http.patch<Monitor>(
    `/monitors/${encodeURIComponent(monitorId)}/notify-policy`,
    { notifyPolicy },
  );
  return data;
}

export async function deleteMonitor(monitorId: string): Promise<void> {
  await http.delete(`/monitors/${encodeURIComponent(monitorId)}`);
}

export type MonitorSubscriptionResult = {
  monitorId: string;
  subscribedAt: string;
  muted: boolean;
  pushOnDevelopmentUpdate: boolean;
  emailOnDevelopmentUpdate?: boolean;
};

export async function subscribeMonitor(monitorId: string): Promise<MonitorSubscriptionResult> {
  const { data } = await http.post<MonitorSubscriptionResult>(
    `/monitors/${encodeURIComponent(monitorId)}/subscribe`,
  );
  return data;
}

export async function unsubscribeMonitor(monitorId: string): Promise<void> {
  await http.delete(`/monitors/${encodeURIComponent(monitorId)}/subscription`);
}

export async function patchMonitorSubscription(
  monitorId: string,
  body: {
    muted?: boolean;
    pushOnDevelopmentUpdate?: boolean;
    emailOnDevelopmentUpdate?: boolean;
  },
): Promise<MonitorSubscriptionResult> {
  const { data } = await http.patch<MonitorSubscriptionResult>(
    `/monitors/${encodeURIComponent(monitorId)}/subscription`,
    body,
  );
  return data;
}
