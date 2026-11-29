import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import {
  SOURCE_PROFILE_CONFIDENCES,
  SOURCE_PROFILE_SOURCE_ROLES,
  type SourceProfileConfidence,
  type SourceProfileSourceRole,
} from '../source-profile';
import {
  SOURCE_PROFILE_AUDIENCES,
  SOURCE_PROFILE_CONTENT_LANGUAGES,
  SOURCE_PROFILE_CONTENT_TYPES,
  SOURCE_PROFILE_GEO_MARKETS,
  SOURCE_PROFILE_INDUSTRIES,
  SOURCE_PROFILE_UPDATE_CADENCES,
  SOURCE_PROFILE_VERTICALS,
} from '../source-profile-taxonomy';

export class SourceProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  summary?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  coverage?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  exclusions?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(24)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  tags?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @IsIn([...SOURCE_PROFILE_GEO_MARKETS], { each: true })
  geoMarkets?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @IsIn([...SOURCE_PROFILE_VERTICALS], { each: true })
  verticals?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsIn([...SOURCE_PROFILE_INDUSTRIES], { each: true })
  industries?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @IsIn([...SOURCE_PROFILE_CONTENT_LANGUAGES], { each: true })
  languages?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @IsIn([...SOURCE_PROFILE_CONTENT_TYPES], { each: true })
  contentTypes?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(16)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  topics?: string[];

  @IsOptional()
  @IsString()
  @IsIn([...SOURCE_PROFILE_UPDATE_CADENCES])
  updateCadence?: string;

  @IsOptional()
  @IsString()
  @IsIn([...SOURCE_PROFILE_AUDIENCES])
  audience?: string;

  @IsOptional()
  @IsString()
  @IsIn([...SOURCE_PROFILE_SOURCE_ROLES])
  sourceRole?: SourceProfileSourceRole;

  @IsOptional()
  @IsString()
  @IsIn([...SOURCE_PROFILE_CONFIDENCES])
  confidence?: SourceProfileConfidence;
}
