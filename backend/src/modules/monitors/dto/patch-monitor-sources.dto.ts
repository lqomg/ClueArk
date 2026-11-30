import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsMongoId,
  IsNumber,
  IsOptional,
  ValidateNested,
  Max,
  Min,
} from 'class-validator';
import { MONITOR_SOURCE_ROLES, MONITOR_FEED_STRICTNESS_VALUES, type MonitorSourceRole, type MonitorFeedStrictness } from '../monitor-source-role';

export class PatchMonitorSourceBindingDto {
  @IsMongoId()
  sourceId!: string;

  @IsIn([...MONITOR_SOURCE_ROLES])
  role!: MonitorSourceRole;

  @IsOptional()
  @IsIn([...MONITOR_FEED_STRICTNESS_VALUES])
  feedStrictness?: MonitorFeedStrictness;
}

export class PatchMonitorSourcesDto {
  @IsOptional()
  @IsArray()
  @ArrayMinSize(0)
  @ArrayMaxSize(50)
  @IsMongoId({ each: true })
  sourceIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => PatchMonitorSourceBindingDto)
  sourceBindings?: PatchMonitorSourceBindingDto[];

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1)
  minCosine?: number;
}
