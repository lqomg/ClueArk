import { IsBoolean, IsOptional } from 'class-validator';
import { Transform } from 'class-transformer';

function toOptionalBoolean(value: unknown): boolean | undefined {
  if (value === true || value === 'true' || value === '1') return true;
  if (value === false || value === 'false' || value === '0') return false;
  return undefined;
}

export class PreviewDevelopmentConsolidationsQueryDto {
  /** 为 true 时对灰区对调用挂卡 LLM；默认只规划同簇 / 近重 */
  @IsOptional()
  @Transform(({ value }) => toOptionalBoolean(value))
  @IsBoolean()
  grayZone?: boolean;
}
