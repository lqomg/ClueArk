import { IsBoolean, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class ReindexSourceProfilesDto {
  @IsOptional()
  @IsString()
  afterId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  batchLimit?: number;

  /** Default true: rebuild enabled sources only (main recall path) */
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  enabledOnly?: boolean;
}
