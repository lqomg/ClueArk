import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthCoreModule } from '../auth/auth-core.module';
import { UsersModule } from '../users/users.module';
import { SourcesModule } from '../sources/sources.module';
import { MonitorsModule } from '../monitors/monitors.module';
import { AdminGuard } from './guards/admin.guard';
import { AdminSourcesController } from './admin-sources.controller';
import { AdminUsersController } from './admin-users.controller';
import { AdminAuthController } from './admin-auth.controller';
import { AdminMonitorsController } from './admin-monitors.controller';
import { MonitorsAdminService } from './monitors-admin.service';
import { JobCenterAdminModule } from '../job-center/job-center-admin.module';
import { FeedItemsModule } from '../feed-items/feed-items.module';
import { Monitor, MonitorSchema } from '../monitors/schemas/monitor.schema';
import { FeedItem, FeedItemSchema } from '../feed-items/schemas/feed-item.schema';
import { AdminFeedItemsController } from './admin-feed-items.controller';
import { FeedItemsAdminService } from './feed-items-admin.service';
import { Notification, NotificationSchema } from '../intel-agent/notifications/schemas/notification.schema';
import {
  MonitorAlert,
  MonitorAlertSchema,
} from '../intel-agent/alert/schemas/monitor-alert.schema';
import { Source, SourceSchema } from '../sources/schemas/source.schema';
import { Job, JobSchema } from '../job-center/schemas/job.schema';
import { LlmCallLog, LlmCallLogSchema } from '../llm/schemas/llm-call-log.schema';
import { AdminNotificationsController } from './admin-notifications.controller';
import { NotificationsAdminService } from './notifications-admin.service';
import { NotificationsModule } from '../intel-agent/notifications/notifications.module';
import { MonitorTuningModule } from '../monitor-tuning/monitor-tuning.module';
import { AlertModule } from '../intel-agent/alert/alert.module';
import { DevelopmentsModule } from '../intel-agent/developments/developments.module';
import { MonitorSubscriptionsModule } from '../monitor-subscriptions/monitor-subscriptions.module';
import { JobCenterCoreModule } from '../job-center/job-center-core.module';
import { AdminOfficialMonitorsController } from './admin-official-monitors.controller';
import { OfficialMonitorsAdminService } from './official-monitors-admin.service';

@Module({
  imports: [
    AuthCoreModule,
    UsersModule,
    SourcesModule,
    MonitorsModule,
    FeedItemsModule,
    JobCenterAdminModule,
    JobCenterCoreModule,
    NotificationsModule,
    MonitorTuningModule,
    AlertModule,
    DevelopmentsModule,
    MonitorSubscriptionsModule,
    MongooseModule.forFeature([
      { name: Monitor.name, schema: MonitorSchema },
      { name: FeedItem.name, schema: FeedItemSchema },
      { name: Notification.name, schema: NotificationSchema },
      { name: MonitorAlert.name, schema: MonitorAlertSchema },
      { name: Source.name, schema: SourceSchema },
      { name: Job.name, schema: JobSchema },
      { name: LlmCallLog.name, schema: LlmCallLogSchema },
    ]),
  ],
  controllers: [
    AdminAuthController,
    AdminSourcesController,
    AdminUsersController,
    AdminMonitorsController,
    AdminOfficialMonitorsController,
    AdminFeedItemsController,
    AdminNotificationsController,
  ],
  providers: [
    AdminGuard,
    MonitorsAdminService,
    FeedItemsAdminService,
    NotificationsAdminService,
    OfficialMonitorsAdminService,
  ],
})
export class AdminModule {}
