import { Types } from 'mongoose';
import type { ListLlmCallLogsQueryDto } from './dto/list-llm-call-logs.query.dto';

export function buildAdminLlmCallLogFilter(q: ListLlmCallLogsQueryDto): Record<string, unknown> {
  const filter: Record<string, unknown> = {};
  if (q.task) filter.task = q.task;
  if (q.status) filter.status = q.status;
  if (q.invocationContext) filter.invocationContext = q.invocationContext;
  if (q.providerSlug?.trim()) filter.providerSlug = q.providerSlug.trim();
  if (q.jobId && Types.ObjectId.isValid(q.jobId)) {
    filter.jobId = new Types.ObjectId(q.jobId);
  }
  if (q.feedItemId && Types.ObjectId.isValid(q.feedItemId)) {
    filter.feedItemId = new Types.ObjectId(q.feedItemId);
  }
  if (q.monitorId && Types.ObjectId.isValid(q.monitorId)) {
    filter.monitorId = new Types.ObjectId(q.monitorId);
  }
  if (q.from || q.to) {
    const createdAt: Record<string, Date> = {};
    if (q.from) {
      const d = new Date(q.from);
      if (!Number.isNaN(d.getTime())) createdAt.$gte = d;
    }
    if (q.to) {
      const d = new Date(q.to);
      if (!Number.isNaN(d.getTime())) createdAt.$lte = d;
    }
    if (Object.keys(createdAt).length) filter.createdAt = createdAt;
  }
  return filter;
}

export function shouldEstimateLlmCallLogCount(filter: Record<string, unknown>): boolean {
  return Object.keys(filter).length === 0;
}
