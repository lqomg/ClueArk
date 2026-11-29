import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

class ClusterPatchDto {
  @IsOptional() @Type(() => Number) @IsNumber() @Min(1) @Max(30) lookbackDays?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(1) @Max(168) maxPairHours?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0.5) @Max(0.999) simTitle?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(50) @Max(2000) candidateCap?: number;
}

class MonitorPatchDto {
  @IsOptional() @Type(() => Number) @IsNumber() @Min(1) @Max(2160) defaultRecentHours?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(100) @Max(20000) timelineCandidateCap?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(1) @Max(2160) backfillHours?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1) defaultMinCosine?: number;
}

class SourcePollPatchDto {
  @IsOptional() @Type(() => Number) @IsNumber() @Min(60) @Max(86400) defaultSec?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(60) @Max(86400) unmonitoredDefaultSec?: number;
}

class AppPatchDto {
  @IsOptional() @IsString() defaultTimezone?: string;
  @IsOptional() @IsString() defaultLocale?: string;
}

class WorkerQueuesPatchDto {
  @IsOptional() @Type(() => Number) @IsNumber() @Min(1) @Max(20) ingest?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(1) @Max(20) pipeline?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(1) @Max(20) intel?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(1) @Max(5) localize?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(1) @Max(20) push?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(1) @Max(10) crawl?: number;
}

class WorkerTicksPatchDto {
  @IsOptional() @Type(() => Number) @IsNumber() @Min(5) @Max(300) sourcePollSec?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(5) @Max(300) crawlSocialSec?: number;
}

class WorkerCronsPatchDto {
  @IsOptional() @IsString() reconcile?: string;
  @IsOptional() @IsString() coverageHealth?: string;
}

class WorkerPatchDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => WorkerQueuesPatchDto)
  queues?: WorkerQueuesPatchDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => WorkerTicksPatchDto)
  ticks?: WorkerTicksPatchDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => WorkerCronsPatchDto)
  crons?: WorkerCronsPatchDto;

  @IsOptional()
  @IsBoolean()
  coverageHealthEnabled?: boolean;
}

export class PatchSystemSettingsDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => ClusterPatchDto)
  cluster?: ClusterPatchDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => MonitorPatchDto)
  monitor?: MonitorPatchDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => SourcePollPatchDto)
  sourcePoll?: SourcePollPatchDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => AppPatchDto)
  app?: AppPatchDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => WorkerPatchDto)
  worker?: WorkerPatchDto;
}
