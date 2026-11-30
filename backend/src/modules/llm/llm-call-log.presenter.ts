import { Types } from 'mongoose';
import type { LlmCallLog } from './schemas/llm-call-log.schema';

export type AdminLlmCallLogDto = {
  id: string;
  task: string;
  status: string;
  invocationContext: string;
  jobId: string | null;
  feedItemId: string | null;
  monitorId: string | null;
  userId: string | null;
  providerSlug: string;
  providerLabel?: string;
  model: string;
  latencyMs: number;
  callIndex: number;
  errorMessage: string;
  requestSystemChars: number;
  requestUserChars: number;
  requestSystemPreview: string;
  requestUserPreview: string;
  rawResponseChars: number;
  rawResponsePreview: string;
  createdAt?: Date;
  updatedAt?: Date;
};

type LlmCallLogLean = LlmCallLog & {
  _id: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
};

export function toAdminLlmCallLogDto(
  row: LlmCallLogLean,
  providerLabel?: string,
): AdminLlmCallLogDto {
  return {
    id: String(row._id),
    task: row.task,
    status: row.status,
    invocationContext: row.invocationContext,
    jobId: row.jobId ? String(row.jobId) : null,
    feedItemId: row.feedItemId ? String(row.feedItemId) : null,
    monitorId: row.monitorId ? String(row.monitorId) : null,
    userId: row.userId ? String(row.userId) : null,
    providerSlug: row.providerSlug,
    ...(providerLabel ? { providerLabel } : {}),
    model: row.model,
    latencyMs: row.latencyMs,
    callIndex: row.callIndex ?? 0,
    errorMessage: row.errorMessage ?? '',
    requestSystemChars: row.requestSystemChars ?? 0,
    requestUserChars: row.requestUserChars ?? 0,
    requestSystemPreview: row.requestSystemPreview ?? '',
    requestUserPreview: row.requestUserPreview ?? '',
    rawResponseChars: row.rawResponseChars ?? 0,
    rawResponsePreview: row.rawResponsePreview ?? '',
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function collectProviderSlugsFromCallLogs(
  rows: Array<{ providerSlug?: string }>,
): string[] {
  const slugs = new Set<string>();
  for (const row of rows) {
    const s = row.providerSlug?.trim();
    if (s) slugs.add(s);
  }
  return [...slugs];
}
