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

  /** 默认 true：仅重建启用中的信源（选源召回主路径） */
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  enabledOnly?: boolean;
}
