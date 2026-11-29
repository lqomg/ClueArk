import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Monitor, MonitorSchema } from '../monitors/schemas/monitor.schema';
import {
  MonitorSubscription,
  MonitorSubscriptionSchema,
} from './schemas/monitor-subscription.schema';
import { MonitorSubscriptionsService } from './monitor-subscriptions.service';

/**
 * 独立模块：auth / monitors / intel-agent / admin 按需 import。
 * 禁止反向依赖 monitors/auth 的业务服务，避免循环。
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: MonitorSubscription.name, schema: MonitorSubscriptionSchema },
      { name: Monitor.name, schema: MonitorSchema },
    ]),
  ],
  providers: [MonitorSubscriptionsService],
  exports: [MonitorSubscriptionsService, MongooseModule],
})
export class MonitorSubscriptionsModule {}
