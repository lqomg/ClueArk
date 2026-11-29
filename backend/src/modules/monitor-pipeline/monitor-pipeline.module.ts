import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FeedItem, FeedItemSchema } from '../feed-items/schemas/feed-item.schema';
import { Monitor, MonitorSchema } from '../monitors/schemas/monitor.schema';
import { Source, SourceSchema } from '../sources/schemas/source.schema';
import { FeedItemsModule } from '../feed-items/feed-items.module';
import { VectorStoreModule } from '../vector-store/vector-store.module';
import { MonitorPipelineService } from './monitor-pipeline.service';
import { JobCenterCoreModule } from '../job-center/job-center-core.module';
import { MonitorTuningModule } from '../monitor-tuning/monitor-tuning.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: FeedItem.name, schema: FeedItemSchema },
      { name: Monitor.name, schema: MonitorSchema },
      { name: Source.name, schema: SourceSchema },
    ]),
    VectorStoreModule,
    FeedItemsModule,
    JobCenterCoreModule,
    MonitorTuningModule,
  ],
  providers: [MonitorPipelineService],
  exports: [MonitorPipelineService],
})
export class MonitorPipelineModule {}
