import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/** oldPassword required when password exists; otherwise newPassword only (phone/Google, etc.) */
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
