import { http } from '@/shared/api/http';
import type { AdminLlmCallLogDetail, AdminLlmCallLogListResponse } from '@/shared/types';

export async function listLlmCallLogs(
  params: Record<string, string | number | undefined>,
): Promise<AdminLlmCallLogListResponse> {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '') q.set(k, String(v));
  });
  const { data } = await http.get<AdminLlmCallLogListResponse>(`/admin/llm-call-logs?${q}`);
  return data;
}

export async function getLlmCallLog(id: string): Promise<AdminLlmCallLogDetail> {
  const { data } = await http.get<AdminLlmCallLogDetail>(`/admin/llm-call-logs/${id}`);
  return data;
}
