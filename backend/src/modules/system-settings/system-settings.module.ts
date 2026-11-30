import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthCoreModule } from '../auth/auth-core.module';
import { AdminGuard } from '../admin/guards/admin.guard';
import { AdminSystemSettingsController } from './admin-system-settings.controller';
import { SystemSettings, SystemSettingsSchema } from './schemas/system-settings.schema';
import { SystemSettingsService } from './system-settings.service';

@Global()
@Module({
  imports: [
    AuthCoreModule,
    MongooseModule.forFeature([{ name: SystemSettings.name, schema: SystemSettingsSchema }]),
  ],
  controllers: [AdminSystemSettingsController],
  providers: [SystemSettingsService, AdminGuard],
  exports: [SystemSettingsService],
})
export class SystemSettingsModule {}
