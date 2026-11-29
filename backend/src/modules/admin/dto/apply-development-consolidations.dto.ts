import { IsBoolean, IsOptional } from 'class-validator';

export class ApplyDevelopmentConsolidationsDto {
  @IsBoolean()
  confirm: boolean;

  @IsOptional()
  @IsBoolean()
  grayZone?: boolean;
}
