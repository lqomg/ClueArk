import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { JOB_STATUSES, JOB_TYPES } from '../job.types';

export const JOB_LIST_ORDER_BY = ['recent', 'queue'] as const;
export type JobListOrderBy = (typeof JOB_LIST_ORDER_BY)[number];

export class ListJobsQueryDto {
  @IsOptional()
  @IsIn([...JOB_TYPES])
  type?: (typeof JOB_TYPES)[number];

  @IsOptional()
  @IsIn([...JOB_STATUSES])
  status?: (typeof JOB_STATUSES)[number];

  @IsOptional()
  @IsString()
  monitorId?: string;

  @IsOptional()
  @IsString()
  sourceId?: string;

  @IsOptional()
  @IsString()
  feedItemId?: string;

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

  /** Only pending / queued / active */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  unfinished?: boolean;

  /** queue: in-flight first, enqueue time asc; recent: createdAt desc (default) */
  @IsOptional()
  @IsIn([...JOB_LIST_ORDER_BY])
  orderBy?: JobListOrderBy;
}
