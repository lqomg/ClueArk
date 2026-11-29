import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { SOURCE_KINDS, type SourceKind } from '../../sources/source-kind';
import { SOCIAL_PLATFORMS, type SocialPlatform } from '../../sources/social-platform';

export class ListAdminSourcesQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  pageSize?: number = 20;

  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return true;
    if (value === '0' || value === 'false' || value === false) return false;
    return value === '1' || value === 'true' || value === true;
  })
  @IsBoolean()
  includeDisabled?: boolean = true;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @IsString()
  @IsIn([...SOURCE_KINDS])
  kind?: SourceKind;

  @IsOptional()
  @IsString()
  @IsIn([...SOCIAL_PLATFORMS])
  socialPlatform?: SocialPlatform;

  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (value === '0' || value === 'false' || value === false) return false;
    if (value === '1' || value === 'true' || value === true) return true;
    return undefined;
  })
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsString()
  @IsIn(['displayName', 'updatedAt', 'createdAt'])
  sortBy?: 'displayName' | 'updatedAt' | 'createdAt' = 'displayName';

  @IsOptional()
  @IsString()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc' = 'asc';
}
