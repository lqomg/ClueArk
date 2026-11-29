import { IsEmail, IsString, Length, Matches } from 'class-validator';

export class BindEmailDto {
  @IsEmail()
  email: string;

  @IsString()
  @Length(6, 6)
  @Matches(/^\d{6}$/, { message: 'invalid_code' })
  code: string;
}
