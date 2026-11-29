import { IsArray, IsOptional, IsString, MaxLength } from 'class-validator';

export class PatchMonitorTuningDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  extraEntities?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  extraKeywords?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  vectorAddendum?: string;
}
