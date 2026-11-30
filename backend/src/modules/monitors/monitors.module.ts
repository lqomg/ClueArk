import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthGuardsModule } from '../auth/auth-guards.module';
import { LlmModule } from '../llm/llm.module';
import { FeedItemsModule } from '../feed-items/feed-items.module';
import { FeedItem, FeedItemSchema } from '../feed-items/schemas/feed-item.schema';
import { VectorStoreModule } from '../vector-store/vector-store.module';
import { MonitorPipelineModule } from '../monitor-pipeline/monitor-pipeline.module';
import { AlertModule } from '../intel-agent/alert/alert.module';
import { DevelopmentsModule } from '../intel-agent/developments/developments.module';
import { NotificationsModule } from '../intel-agent/notifications/notifications.module';
import { JobCenterCoreModule } from '../job-center/job-center-core.module';
import { ObjectStorageModule } from '../object-storage/object-storage.module';
import { SourcesModule } from '../sources/sources.module';
import { Source, SourceSchema } from '../sources/schemas/source.schema';
import { Monitor, MonitorSchema } from './schemas/monitor.schema';
import { MonitorsService } from './monitors.service';
import { MonitorsController } from './monitors.controller';
import { PublicShareController } from './public-share.controller';
import { MonitoredSourcesService } from './monitored-sources.service';
import { SourceSelectionService } from './source-selection.service';
import { CoverageHealthService } from './coverage-health.service';
import { MonitorCoverageRepairService } from './monitor-coverage-repair.service';
import { MonitorTuningModule } from '../monitor-tuning/monitor-tuning.module';
import { MonitorSubscriptionsModule } from '../monitor-subscriptions/monitor-subscriptions.module';
import { MonitorCoverService } from './cover/monitor-cover.service';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Monitor.name, schema: MonitorSchema },
      { name: Source.name, schema: SourceSchema },
      { name: FeedItem.name, schema: FeedItemSchema },
    ]),
    AuthGuardsModule,
    LlmModule,
    FeedItemsModule,
    VectorStoreModule,
    MonitorPipelineModule,
    ObjectStorageModule,
    DevelopmentsModule,
    NotificationsModule,
    MonitorSubscriptionsModule,
    UsersModule,
    forwardRef(() => AlertModule),
    forwardRef(() => SourcesModule),
    JobCenterCoreModule,
    MonitorTuningModule,
  ],
  controllers: [MonitorsController, PublicShareController],
  providers: [
    MonitorsService,
    MonitoredSourcesService,
    SourceSelectionService,
    MonitorCoverService,
    CoverageHealthService,
    MonitorCoverageRepairService,
  ],
  exports: [
    MongooseModule,
    MonitorsService,
    MonitoredSourcesService,
    SourceSelectionService,
    MonitorCoverService,
    CoverageHealthService,
    MonitorCoverageRepairService,
  ],
})
export class MonitorsModule {}
