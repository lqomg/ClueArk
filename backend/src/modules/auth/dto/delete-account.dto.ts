import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class DeleteAccountDto {
  @IsEmail()
  @MaxLength(320)
  email: string;

  @IsString()
  @MinLength(6)
  password: string;
}
