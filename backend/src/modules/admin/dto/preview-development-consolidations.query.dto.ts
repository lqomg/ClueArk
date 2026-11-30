import { IsBoolean, IsOptional } from 'class-validator';
import { Transform } from 'class-transformer';

function toOptionalBoolean(value: unknown): boolean | undefined {
  if (value === true || value === 'true' || value === '1') return true;
  if (value === false || value === 'false' || value === '0') return false;
  return undefined;
}

export class PreviewDevelopmentConsolidationsQueryDto {
  /** When true, call attach LLM for gray pairs; default plans same-cluster / near-dup only */
  @IsOptional()
  @Transform(({ value }) => toOptionalBoolean(value))
  @IsBoolean()
  grayZone?: boolean;
}
