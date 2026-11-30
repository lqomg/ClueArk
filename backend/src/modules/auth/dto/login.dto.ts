import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  // Email-only login
  @IsEmail()
  @MaxLength(320)
  account: string;

  @IsString()
  @MinLength(6)
  password: string;
}
