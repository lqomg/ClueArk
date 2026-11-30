import { IsString, Length, Matches } from 'class-validator';

export class ExchangeImpersonationDto {
  @IsString()
  @Length(32, 128)
  @Matches(/^[a-f0-9]+$/i)
  code: string;
}
