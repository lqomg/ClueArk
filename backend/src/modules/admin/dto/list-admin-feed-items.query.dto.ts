import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsMongoId, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

/** pending = not embedded (including missing field); not a literal ingest status */
const PIPELINE_STATUSES = ['pending', 'embedded', 'matched', 'failed'] as const;

export class ListAdminFeedItemsQueryDto {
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
  pageSize?: number = 20;

  @IsOptional()
  @IsMongoId()
  sourceId?: string;

  @IsOptional()
  @IsIn([...PIPELINE_STATUSES])
  pipelineStatus?: (typeof PIPELINE_STATUSES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @IsDateString()
  publishedFrom?: string;

  @IsOptional()
  @IsDateString()
  publishedTo?: string;
}
