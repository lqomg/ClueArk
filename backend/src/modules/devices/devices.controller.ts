import { Body, Controller, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ForbidImpersonationGuard } from '../auth/guards/forbid-impersonation.guard';
import { CurrentUser } from '../auth/decorators';
import { DevicesService } from './devices.service';
import { RegisterDeviceDto, UpdateDevicePreferencesDto } from './dto';

@Controller('devices')
@UseGuards(JwtAuthGuard, ForbidImpersonationGuard)
export class DevicesController {
  constructor(private readonly devicesService: DevicesService) {}

  @Post('register')
  async register(@CurrentUser('userId') userId: string, @Body() body: RegisterDeviceDto) {
    const doc = await this.devicesService.registerOrUpdateDevice(userId, body);
    return {
      deviceId: doc.deviceId,
      platform: doc.platform,
      channel: doc.channel,
      enabled: doc.enabled,
      notificationEnabled: doc.notificationEnabled,
    };
  }

  @Patch(':deviceId')
  async updatePreferences(
    @CurrentUser('userId') userId: string,
    @Param('deviceId') deviceId: string,
    @Body() body: UpdateDevicePreferencesDto,
  ) {
    const doc = await this.devicesService.updatePreferences(userId, deviceId, body);
    return { ok: !!doc };
  }

  @Post(':deviceId/heartbeat')
  async heartbeat(@CurrentUser('userId') userId: string, @Param('deviceId') deviceId: string) {
    await this.devicesService.heartbeat(userId, deviceId);
    return { ok: true };
  }

  @Post(':deviceId/disable')
  async disable(@CurrentUser('userId') userId: string, @Param('deviceId') deviceId: string) {
    await this.devicesService.disable(userId, deviceId);
    return { ok: true };
  }
}
