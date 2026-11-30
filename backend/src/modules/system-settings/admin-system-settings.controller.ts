import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AdminGuard } from '../admin/guards/admin.guard';
import { PatchSystemSettingsDto } from './dto/patch-system-settings.dto';
import { SystemSettingsService } from './system-settings.service';

@Controller('admin/system-settings')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminSystemSettingsController {
  constructor(private readonly systemSettings: SystemSettingsService) {}

  @Get()
  get() {
    return this.systemSettings.getForAdmin();
  }

  @Patch()
  patch(@Body() dto: PatchSystemSettingsDto) {
    return this.systemSettings.patch(dto);
  }
}
