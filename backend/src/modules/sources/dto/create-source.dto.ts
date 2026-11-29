import { IsIn, IsOptional, IsString, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { SOURCE_KINDS, type SourceKind } from '../source-kind';
import { SourceRssDto } from './source-rss.dto';
import { SourceSocialDto } from './source-social.dto';
import { SourceWebDto } from './source-web.dto';
import { SourceProfileDto } from './source-profile.dto';

export class CreateSourceDto {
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
  @Type(() => SourceWebDto)
  web?: SourceWebDto;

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
}
