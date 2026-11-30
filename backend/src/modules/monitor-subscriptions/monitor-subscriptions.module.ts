import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Monitor, MonitorSchema } from '../monitors/schemas/monitor.schema';
import {
  MonitorSubscription,
  MonitorSubscriptionSchema,
} from './schemas/monitor-subscription.schema';
import { MonitorSubscriptionsService } from './monitor-subscriptions.service';

/**
 * Standalone module: auth / monitors / intel-agent / admin import as needed.
 * Do not import monitors/auth business services backward—avoid cycles.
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
