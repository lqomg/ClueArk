import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';

export class ListMonitorsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(24)
  @Max(2160)
  /** 与情报/时间线一致的聚合时间窗（小时），默认由服务配置决定 */
  recentHours?: number;

  /** 专题卡片预览：每条附带最新进展与提醒摘录；首页/管理列表勿开 */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  includePreview?: boolean;
}
