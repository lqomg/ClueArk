import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { MongooseModule } from '@nestjs/mongoose';
import { FeedItemsModule } from '../feed-items/feed-items.module';
import { MonitorsModule } from '../monitors/monitors.module';
import { MonitorPipelineModule } from '../monitor-pipeline/monitor-pipeline.module';
import { IntelAgentModule } from '../intel-agent/intel-agent.module';
import { AlertModule } from '../intel-agent/alert/alert.module';
import { DevelopmentsModule } from '../intel-agent/developments/developments.module';
import { HengModule } from '../heng/heng.module';
import { Source, SourceSchema } from '../sources/schemas/source.schema';
import { NotificationsModule } from '../intel-agent/notifications/notifications.module';
import { SourcesModule } from '../sources/sources.module';
import { TwidataModule } from '../twidata/twidata.module';
import { JobCenterCoreModule } from './job-center-core.module';
import { JobHandlerService } from './job-handler.service';
import { JobProcessorsService } from './job-processors.service';
import { JobTickScheduler } from './job-tick.scheduler';
import { WorkerRuntimeCoordinator } from './worker-runtime.coordinator';

@Module({
  imports: [
    JobCenterCoreModule,
    ScheduleModule.forRoot(),
    MongooseModule.forFeature([{ name: Source.name, schema: SourceSchema }]),
    FeedItemsModule,
    MonitorsModule,
    MonitorPipelineModule,
    IntelAgentModule,
    AlertModule,
    DevelopmentsModule,
    HengModule,
    NotificationsModule,
    TwidataModule,
    SourcesModule,
  ],
  providers: [
    JobHandlerService,
    JobProcessorsService,
    JobTickScheduler,
    WorkerRuntimeCoordinator,
  ],
})
export class JobCenterWorkerModule {}
