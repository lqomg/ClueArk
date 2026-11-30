import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';

export class ListMonitorsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(24)
  @Max(2160)
  /** Aggregation window (hours), aligned with intel/timeline; default from service config */
  recentHours?: number;

  /** Monitor card preview: latest development + alert excerpts per row; avoid on home/admin list */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  includePreview?: boolean;
}
