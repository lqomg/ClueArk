import { IsBoolean, IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { DEVICE_CHANNELS, DEVICE_PLATFORMS } from '../device.constants';

export class RegisterDeviceDto {
  @IsString()
  @MinLength(4)
  @MaxLength(128)
  deviceId: string;

  @IsEnum(DEVICE_PLATFORMS)
  platform: string;

  @IsEnum(DEVICE_CHANNELS)
  channel: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  token?: string;

  @IsOptional()
  @IsBoolean()
  notificationEnabled?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  appVersion?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  osVersion?: string;
}
