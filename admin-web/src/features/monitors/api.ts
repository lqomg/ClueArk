import { http } from '@/shared/api/http';
import type {
  AdminMonitorActionJobResponse,
  AdminMonitorDetail,
  AdminMonitorListResponse,
  AdminMonitorOpsOverview,
  AdminMonitorTuningProfile,
  MonitorSourceBinding,
  MonitorTopicScope,
} from '@/shared/types';

export async function listMonitors(params: {
  page: number;
  pageSize: number;
  search?: string;
  userId?: string;
  ownerEmail?: string;
  createStatus?: string;
  isOfficial?: boolean;
}): Promise<AdminMonitorListResponse> {
  const q = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
  });
  if (params.search?.trim()) q.set('search', params.search.trim());
  if (params.userId?.trim()) q.set('userId', params.userId.trim());
  if (params.ownerEmail?.trim()) q.set('ownerEmail', params.ownerEmail.trim());
  if (params.createStatus?.trim()) q.set('createStatus', params.createStatus.trim());
  if (params.isOfficial === true) q.set('isOfficial', 'true');
  if (params.isOfficial === false) q.set('isOfficial', 'false');
  const { data } = await http.get<AdminMonitorListResponse>(`/admin/monitors?${q}`);
  return data;
}

export async function getMonitor(id: string): Promise<AdminMonitorDetail> {
  const { data } = await http.get<AdminMonitorDetail>(`/admin/monitors/${id}`);
  return data;
}

export async function getMonitorOpsOverview(id: string): Promise<AdminMonitorOpsOverview> {
  const { data } = await http.get<AdminMonitorOpsOverview>(
    `/admin/monitors/${id}/ops-overview`,
  );
  return data;
}

export async function getMonitorTuning(id: string): Promise<AdminMonitorTuningProfile> {
  const { data } = await http.get<AdminMonitorTuningProfile>(`/admin/monitors/${id}/tuning`);
  return data;
}

export async function deleteMonitor(id: string): Promise<void> {
  await http.delete(`/admin/monitors/${id}`);
}

export async function patchMonitorSources(
  id: string,
  body: {
    sourceIds: string[];
    sourceBindings?: MonitorSourceBinding[];
    minCosine?: number;
  },
): Promise<AdminMonitorDetail> {
  const { data } = await http.patch<AdminMonitorDetail>(`/admin/monitors/${id}/sources`, body);
  return data;
}

export async function patchMonitorTopicScope(
  id: string,
  body: Partial<MonitorTopicScope>,
): Promise<AdminMonitorDetail> {
  const { data } = await http.patch<AdminMonitorDetail>(`/admin/monitors/${id}/topic-scope`, body);
  return data;
}

export async function patchMonitorTuning(
  id: string,
  body: Partial<
    Pick<AdminMonitorTuningProfile, 'extraEntities' | 'extraKeywords' | 'vectorAddendum'>
  >,
): Promise<AdminMonitorTuningProfile> {
  const { data } = await http.patch<AdminMonitorTuningProfile>(
    `/admin/monitors/${id}/tuning`,
    body,
  );
  return data;
}

export async function rebuildMonitorVector(id: string): Promise<AdminMonitorActionJobResponse> {
  const { data } = await http.post<AdminMonitorActionJobResponse>(
    `/admin/monitors/${id}/rebuild-vector`,
  );
  return data;
}

export type AdminGateDecisionItem = {
  id: string;
  finalAction: 'wake' | 'drop';
  summaryReason: string;
  itemTitle: string;
  sourceDisplayName: string;
  sourceRole: string;
  createdAt: string;
  feedItemId: string;
  alertId: string | null;
  llm: {
    action: string;
    reason: string;
    promptHash: string;
    callLogId: string;
    failed: boolean;
    inScope?: boolean | null;
    scopeForced?: boolean;
  } | null;
  stages: Array<{
    stage: string;
    action: string;
    reasonCode: string;
    reasonText: string;
    score: number | null;
    band: string;
  }>;
};

export async function listMonitorGateDecisions(
  id: string,
  params: {
    page?: number;
    pageSize?: number;
    recentHours?: number;
    action?: 'wake' | 'drop';
  } = {},
): Promise<{
  items: AdminGateDecisionItem[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const q = new URLSearchParams();
  if (params.page) q.set('page', String(params.page));
  if (params.pageSize) q.set('pageSize', String(params.pageSize));
  if (params.recentHours) q.set('recentHours', String(params.recentHours));
  if (params.action) q.set('action', params.action);
  const qs = q.toString();
  const { data } = await http.get<{
    items: AdminGateDecisionItem[];
    total: number;
    page: number;
    pageSize: number;
  }>(`/admin/monitors/${id}/gate-decisions${qs ? `?${qs}` : ''}`);
  return data;
}

export type AdminDevelopmentConsolidationReason = 'cluster' | 'near_dup' | 'llm';

export type AdminDevelopmentConsolidationEdge = {
  keeperId: string;
  loserId: string;
  reason: AdminDevelopmentConsolidationReason;
  keeperTitle: string;
  loserTitle: string;
  score: number | null;
};

export type AdminDevelopmentConsolidationPreview = {
  monitorId: string;
  scanned: number;
  grayZone: boolean;
  grayZonePairsConsidered: number;
  edges: AdminDevelopmentConsolidationEdge[];
  grayZonePairs: Array<{
    keeperId: string;
    loserId: string;
    keeperTitle: string;
    loserTitle: string;
    score: number;
  }>;
};

export type AdminDevelopmentConsolidationApplyResult = AdminDevelopmentConsolidationPreview & {
  merged: number;
  notified: false;
};

export async function previewMonitorDevelopmentConsolidations(
  id: string,
  grayZone = false,
): Promise<AdminDevelopmentConsolidationPreview> {
  const q = grayZone ? '?grayZone=true' : '';
  const { data } = await http.get<AdminDevelopmentConsolidationPreview>(
    `/admin/monitors/${id}/development-consolidations${q}`,
    { timeout: grayZone ? 180_000 : 30_000 },
  );
  return data;
}

export async function applyMonitorDevelopmentConsolidations(
  id: string,
  grayZone = false,
): Promise<AdminDevelopmentConsolidationApplyResult> {
  const { data } = await http.post<AdminDevelopmentConsolidationApplyResult>(
    `/admin/monitors/${id}/development-consolidations`,
    { confirm: true, grayZone },
    { timeout: 180_000 },
  );
  return data;
}
