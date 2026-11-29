import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { LlmTaskKind } from './llm-task.types';
import type { LlmCallContext, LlmInvocationContext } from './llm-call-context.types';
import {
  LLM_CALL_LOG_ERROR_MAX,
  LLM_CALL_LOG_LIST_EXCLUSION,
  LLM_CALL_LOG_REQUEST_PREVIEW_MAX,
  LLM_CALL_LOG_RESPONSE_PREVIEW_MAX,
} from './llm-call-log.constants';
import { shouldEstimateLlmCallLogCount } from './llm-call-log-list.util';
import { clipTextPreview } from './llm-text-preview.util';
import {
  LlmCallLog,
  LlmCallLogDocument,
  LlmCallLogStatus,
} from './schemas/llm-call-log.schema';

export type LlmCallLogWriteInput = {
  task: LlmTaskKind;
  status: LlmCallLogStatus;
  providerSlug: string;
  model: string;
  latencyMs: number;
  system: string;
  user: string;
  rawResponse?: string;
  errorMessage?: string;
  context?: LlmCallContext;
};

function toObjectId(raw: string | undefined): Types.ObjectId | null {
  const s = raw?.trim();
  if (!s || !Types.ObjectId.isValid(s)) return null;
  return new Types.ObjectId(s);
}

function resolveInvocationContext(ctx?: LlmCallContext): LlmInvocationContext {
  if (ctx?.invocationContext) return ctx.invocationContext;
  if (ctx?.jobId) return 'job';
  return 'internal';
}

@Injectable()
export class LlmCallLogService {
  constructor(
    @InjectModel(LlmCallLog.name)
    private readonly callLogModel: Model<LlmCallLogDocument>,
  ) {}

  async record(input: LlmCallLogWriteInput): Promise<string> {
    const system = input.system ?? '';
    const user = input.user ?? '';
    const rawResponse = input.rawResponse ?? '';
    const ctx = input.context;

    const doc = await this.callLogModel.create({
      task: input.task,
      status: input.status,
      invocationContext: resolveInvocationContext(ctx),
      jobId: toObjectId(ctx?.jobId),
      feedItemId: toObjectId(ctx?.feedItemId),
      monitorId: toObjectId(ctx?.monitorId),
      userId: toObjectId(ctx?.userId),
      providerSlug: input.providerSlug.trim(),
      model: input.model.trim(),
      latencyMs: Math.max(0, input.latencyMs | 0),
      callIndex: Math.max(0, ctx?.callIndex ?? 0),
      errorMessage: clipTextPreview(input.errorMessage ?? '', LLM_CALL_LOG_ERROR_MAX),
      requestSystemChars: system.length,
      requestUserChars: user.length,
      requestSystemPreview: clipTextPreview(system, LLM_CALL_LOG_REQUEST_PREVIEW_MAX),
      requestUserPreview: clipTextPreview(user, LLM_CALL_LOG_REQUEST_PREVIEW_MAX),
      rawResponseChars: rawResponse.length,
      rawResponsePreview: clipTextPreview(rawResponse, LLM_CALL_LOG_RESPONSE_PREVIEW_MAX),
    });

    return String(doc._id);
  }

  async list(filter: Record<string, unknown>, page: number, pageSize: number) {
    const skip = (page - 1) * pageSize;
    const [items, total] = await Promise.all([
      this.callLogModel
        .find(filter)
        .select(LLM_CALL_LOG_LIST_EXCLUSION)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(pageSize)
        .lean()
        .exec(),
      shouldEstimateLlmCallLogCount(filter)
        ? this.callLogModel.estimatedDocumentCount().exec()
        : this.callLogModel.countDocuments(filter).exec(),
    ]);
    return { items, total };
  }

  async findById(id: string) {
    if (!Types.ObjectId.isValid(id)) return null;
    return this.callLogModel.findById(id).lean().exec();
  }

  async markValidationFailed(callLogId: string, errorMessage: string): Promise<void> {
    if (!Types.ObjectId.isValid(callLogId)) return;
    await this.callLogModel
      .updateOne(
        { _id: new Types.ObjectId(callLogId) },
        {
          $set: {
            status: 'validation_failed',
            errorMessage: clipTextPreview(errorMessage, LLM_CALL_LOG_ERROR_MAX),
          },
        },
      )
      .exec();
  }
}
