import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FeedItem, FeedItemSchema } from '../feed-items/schemas/feed-item.schema';
import { Monitor, MonitorSchema } from '../monitors/schemas/monitor.schema';
import { VectorStoreModule } from '../vector-store/vector-store.module';
import { IntelAgentService } from './intel-agent.service';
import { AlertModule } from './alert/alert.module';

import { DevelopmentsModule } from './developments/developments.module';

/** Intel layer entry module: consumes item.ready → admission + judge. */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: FeedItem.name, schema: FeedItemSchema },
      { name: Monitor.name, schema: MonitorSchema },
    ]),
    VectorStoreModule,
    forwardRef(() => AlertModule),
    DevelopmentsModule,
  ],
  providers: [IntelAgentService],
  exports: [IntelAgentService, DevelopmentsModule],
})
export class IntelAgentModule {}