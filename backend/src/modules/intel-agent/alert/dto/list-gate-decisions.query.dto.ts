import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { GATE_FINAL_ACTIONS } from '../schemas/monitor-gate-decision.schema';

export class ListGateDecisionsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize?: number = 20;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(24 * 90)
  recentHours?: number = 24 * 7;

  @IsOptional()
  @IsIn([...GATE_FINAL_ACTIONS])
  action?: (typeof GATE_FINAL_ACTIONS)[number];
}
