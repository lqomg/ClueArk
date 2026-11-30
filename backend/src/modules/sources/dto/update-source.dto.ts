import { IsBoolean, IsInt, IsObject, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { SourceProfileDto } from './source-profile.dto';

export class UpdateSourceDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  displayName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;

  /** Partial or full kind config merge; validated by Adapter.parseConfig after merge. */
  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;

  @IsOptional()
  @ValidateNested()
  @Type(() => SourceProfileDto)
  sourceProfile?: SourceProfileDto;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  avatarKey?: string | null;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @IsOptional()
  @IsInt()
  @Min(60)
  @Max(86400)
  pollIntervalSec?: number | null;
}
