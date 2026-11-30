import { IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { SOCIAL_PLATFORMS, type SocialPlatform } from '../social-platform';

export class SourceSocialDto {
  @IsString()
  @IsIn([...SOCIAL_PLATFORMS])
  platform: SocialPlatform;

  @IsOptional()
  @IsString()
  @Matches(/^\d+$/, { message: 'userId must be numeric snowflake' })
  @MaxLength(32)
  userId?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  screenName: string;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  profileUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  bio?: string;
}

export class SourceSocialPatchDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  screenName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  profileUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  bio?: string;
}
