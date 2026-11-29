import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class AppleLoginDto {
  @IsString()
  @MinLength(100)
  @MaxLength(8192)
  identityToken: string;

  /** 仅首次授权时客户端可能拿到；token 无 email 且为新用户时作为兜底 */
  @IsOptional()
  @IsString()
  @MaxLength(320)
  email?: string;
}
