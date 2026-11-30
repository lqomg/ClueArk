import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';
import { SOCIAL_PLATFORMS, type SocialPlatform } from '../../sources/social-platform';

export class ResolveSocialUserDto {
  @IsString()
  @IsIn([...SOCIAL_PLATFORMS])
  platform: SocialPlatform;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  screenName: string;
}
