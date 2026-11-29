import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthGuardsModule } from '../../auth/auth-guards.module';
import { FeedItemsModule } from '../../feed-items/feed-items.module';
import { FeedItem, FeedItemSchema } from '../../feed-items/schemas/feed-item.schema';
import { User, UserSchema } from '../../users/schemas/user.schema';
import { UserDevice, UserDeviceSchema } from '../../devices/schemas/user-device.schema';
import { Notification, NotificationSchema } from './schemas/notification.schema';
import {
  MonitorAlert,
  MonitorAlertSchema,
} from '../alert/schemas/monitor-alert.schema';
import { Source, SourceSchema } from '../../sources/schemas/source.schema';
import { ObjectStorageModule } from '../../object-storage/object-storage.module';
import { NotificationsService } from './notifications.service';
import { PushNotificationService } from './push-notification.service';
import { EmailAlertNotificationService } from './email-alert-notification.service';
import { ApnsPushService } from './apns-push.service';
import { NotificationsController } from './notifications.controller';
import { NotificationsGateway } from './notifications.gateway';
import { DevicesModule } from '../../devices/devices.module';
import { MailModule } from '../../mail/mail.module';
import { Monitor, MonitorSchema } from '../../monitors/schemas/monitor.schema';
import {
  MonitorSubscription,
  MonitorSubscriptionSchema,
} from '../../monitor-subscriptions/schemas/monitor-subscription.schema';

@Module({
  imports: [
    AuthGuardsModule,
    FeedItemsModule,
    DevicesModule,
    ObjectStorageModule,
    MailModule,
    MongooseModule.forFeature([
      { name: Notification.name, schema: NotificationSchema },
      { name: MonitorAlert.name, schema: MonitorAlertSchema },
      { name: Source.name, schema: SourceSchema },
      { name: FeedItem.name, schema: FeedItemSchema },
      { name: User.name, schema: UserSchema },
      { name: UserDevice.name, schema: UserDeviceSchema },
      { name: Monitor.name, schema: MonitorSchema },
      { name: MonitorSubscription.name, schema: MonitorSubscriptionSchema },
    ]),
  ],
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    ApnsPushService,
    PushNotificationService,
    EmailAlertNotificationService,
    NotificationsGateway,
  ],
  exports: [NotificationsService, PushNotificationService, EmailAlertNotificationService],
})
export class NotificationsModule {}

