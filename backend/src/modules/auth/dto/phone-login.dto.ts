import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';

export class PhoneLoginDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  phone: string;

  @IsString()
  @Matches(/^\d{4,6}$/, { message: 'invalid_code' })
  code: string;
}
