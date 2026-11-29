import { http } from './http';
import type {
  HomeFeedResponse,
  HomeFeedStreamTab,
  MonitorDevelopment,
  MorningBriefingResponse,
  PaginatedDevelopments,
} from '@/types/models';

export interface ListMonitorDevelopmentsQuery {
  page?: number;
  pageSize?: number;
  recentHours?: number;
}

function buildQuery(params: ListMonitorDevelopmentsQuery): string {
  const p = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value != null) p.set(key, String(value));
  }
  const qs = p.toString();
  return qs ? `?${qs}` : '';
}

export async function listMonitorDevelopments(
  monitorId: string,
  query: ListMonitorDevelopmentsQuery = {},
): Promise<PaginatedDevelopments> {
  const { data } = await http.get<PaginatedDevelopments>(
    `/monitors/${encodeURIComponent(monitorId)}/developments${buildQuery(query)}`,
  );
  return data;
}

export async function getMonitorDevelopment(
  monitorId: string,
  developmentId: string,
): Promise<MonitorDevelopment> {
  const { data } = await http.get<MonitorDevelopment>(
    `/monitors/${encodeURIComponent(monitorId)}/developments/${encodeURIComponent(developmentId)}`,
  );
  return data;
}

export async function getMonitorDevelopmentByAlert(
  monitorId: string,
  alertId: string,
): Promise<MonitorDevelopment> {
  const { data } = await http.get<MonitorDevelopment>(
    `/monitors/${encodeURIComponent(monitorId)}/developments/by-alert/${encodeURIComponent(alertId)}`,
  );
  return data;
}

/** Query for the cross-topic recent progress inbox. */
export interface HomeFeedQuery {
  recentHours?: number;
  tab?: HomeFeedStreamTab;
  limit?: number;
  cursor?: string;
}

export async function getHomeFeed(query: HomeFeedQuery = {}): Promise<HomeFeedResponse> {
  const { data } = await http.get<HomeFeedResponse>(`/users/me/home-feed${buildQuery(query)}`);
  return data;
}

export interface MorningBriefingQuery {
  recentHours?: number;
}

export async function getMorningBriefing(
  query: MorningBriefingQuery = {},
): Promise<MorningBriefingResponse> {
  const { data } = await http.get<MorningBriefingResponse>(
    `/users/me/morning-briefing${buildQuery(query)}`,
  );
  return data;
}

export async function markMonitorRead(monitorId: string): Promise<void> {
  await http.post(`/monitors/${encodeURIComponent(monitorId)}/read-cursor`);
}
