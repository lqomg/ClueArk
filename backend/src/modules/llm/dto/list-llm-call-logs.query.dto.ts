import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import {
  LLM_CALL_LOG_STATUSES,
  LLM_INVOCATION_CONTEXTS,
} from '../schemas/llm-call-log.schema';
import { LLM_TASK_KINDS } from '../llm-task.types';

const LIST_TASKS = [...LLM_TASK_KINDS] as const;

export class ListLlmCallLogsQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  task?: string;

  @IsOptional()
  @IsIn([...LLM_CALL_LOG_STATUSES])
  status?: (typeof LLM_CALL_LOG_STATUSES)[number];

  @IsOptional()
  @IsIn([...LLM_INVOCATION_CONTEXTS])
  invocationContext?: (typeof LLM_INVOCATION_CONTEXTS)[number];

  @IsOptional()
  @IsString()
  @MaxLength(64)
  providerSlug?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  jobId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  feedItemId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(24)
  monitorId?: string;

  @IsOptional()
  @IsString()
  from?: string;

  @IsOptional()
  @IsString()
  to?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number = 30;
}

export const ADMIN_LIST_LLM_TASKS = LIST_TASKS;
