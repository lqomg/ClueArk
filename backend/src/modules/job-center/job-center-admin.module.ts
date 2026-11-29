import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthCoreModule } from '../auth/auth-core.module';
import { AdminGuard } from '../admin/guards/admin.guard';
import { Monitor, MonitorSchema } from '../monitors/schemas/monitor.schema';
import { Notification, NotificationSchema } from '../intel-agent/notifications/schemas/notification.schema';
import { LlmProvidersModule } from '../llm-providers/llm-providers.module';
import { JobCenterCoreModule } from './job-center-core.module';
import { AdminJobsController } from './admin-jobs.controller';
import { AdminJobsRelationsService } from './admin-jobs-relations.service';
import { AdminPushReplayService } from './admin-push-replay.service';

@Module({
  imports: [
    JobCenterCoreModule,
    LlmProvidersModule,
    AuthCoreModule,
    MongooseModule.forFeature([
      { name: Monitor.name, schema: MonitorSchema },
      { name: Notification.name, schema: NotificationSchema },
    ]),
  ],
  controllers: [AdminJobsController],
  providers: [AdminGuard, AdminJobsRelationsService, AdminPushReplayService],
  exports: [AdminPushReplayService],
})
export class JobCenterAdminModule {}
