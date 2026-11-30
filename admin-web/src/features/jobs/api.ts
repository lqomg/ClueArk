import { http } from '@/shared/api/http';
import type {
  AdminJobDetail,
  AdminJobListResponse,
  AdminJobReplayPushResponse,
  AdminJobRow,
  AdminJobStatsResponse,
} from '@/shared/types';

export type ListJobsParams = {
  page?: number;
  pageSize?: number;
  type?: string;
  status?: string;
  monitorId?: string;
  sourceId?: string;
  feedItemId?: string;
  unfinished?: boolean;
  orderBy?: 'recent' | 'queue';
};

export async function listJobs(params: ListJobsParams): Promise<AdminJobListResponse> {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === '') return;
    if (typeof v === 'boolean') {
      if (v) q.set(k, 'true');
      return;
    }
    q.set(k, String(v));
  });
  const { data } = await http.get<AdminJobListResponse>(`/admin/jobs?${q}`);
  return data;
}

/** First incomplete job for a source (active jobs preferred) */
export async function getSourceActiveJob(sourceId: string): Promise<AdminJobRow | null> {
  const res = await listJobs({
    sourceId,
    unfinished: true,
    orderBy: 'queue',
    page: 1,
    pageSize: 1,
  });
  return res.items[0] ?? null;
}

export async function getJob(id: string): Promise<AdminJobDetail> {
  const { data } = await http.get<AdminJobDetail>(`/admin/jobs/${id}`);
  return data;
}

export async function getJobStats(hours = 24): Promise<AdminJobStatsResponse> {
  const { data } = await http.get<AdminJobStatsResponse>(`/admin/jobs/stats?hours=${hours}`);
  return data;
}

export async function replayJobPush(jobId: string): Promise<AdminJobReplayPushResponse> {
  const { data } = await http.post<AdminJobReplayPushResponse>(`/admin/jobs/${jobId}/replay-push`, {});
  return data;
}
