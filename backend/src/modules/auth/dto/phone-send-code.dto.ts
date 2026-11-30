import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class PhoneSendCodeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  phone: string;
}
