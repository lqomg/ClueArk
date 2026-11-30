import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/** 已有密码时必填 oldPassword；未设密码（手机/Google 等）时仅 newPassword 即可设置 */
export class ChangePasswordDto {
  @IsOptional()
  @IsString()
  @MinLength(6)
  @MaxLength(128)
  oldPassword?: string;

  @IsString()
  @MinLength(6)
  @MaxLength(128)
  newPassword: string;
}
