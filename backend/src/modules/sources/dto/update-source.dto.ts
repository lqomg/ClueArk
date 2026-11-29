import { IsBoolean, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { SourceSocialPatchDto } from './source-social.dto';
import { SourceWebPatchDto } from './source-web.dto';
import { SourceProfileDto } from './source-profile.dto';

export class SourceRssPatchDto {
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(2048)
  feedUrl?: string;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(2048)
  siteUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  titleHint?: string;
}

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

  @IsOptional()
  @ValidateNested()
  @Type(() => SourceRssPatchDto)
  rss?: SourceRssPatchDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => SourceSocialPatchDto)
  social?: SourceSocialPatchDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => SourceWebPatchDto)
  web?: SourceWebPatchDto;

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
