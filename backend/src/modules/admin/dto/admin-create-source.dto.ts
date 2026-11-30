import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { SOURCE_KINDS, type SourceKind } from '../../sources/source-kind';
import { SourceRssDto } from '../../sources/dto/source-rss.dto';
import { SourceSocialDto } from '../../sources/dto/source-social.dto';
import { SourceProfileDto } from '../../sources/dto/source-profile.dto';

/** Admin creates a source */
export class AdminCreateSourceDto {
  @IsString()
  @IsIn([...SOURCE_KINDS])
  kind: SourceKind;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  displayName: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => SourceRssDto)
  rss?: SourceRssDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => SourceSocialDto)
  social?: SourceSocialDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => SourceProfileDto)
  sourceProfile?: SourceProfileDto;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  avatarKey?: string;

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
