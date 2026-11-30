import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class AppleLoginDto {
  @IsString()
  @MinLength(100)
  @MaxLength(8192)
  identityToken: string;

  /** Client may only receive on first authorization; fallback when token lacks email for new users */
  @IsOptional()
  @IsString()
  @MaxLength(320)
  email?: string;
}
