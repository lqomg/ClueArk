import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthGuardsModule } from '../auth/auth-guards.module';
import { LlmModule } from '../llm/llm.module';
import { LlmProvidersModule } from '../llm-providers/llm-providers.module';
import { LoggerModule } from '../logger/logger.module';
import { SystemSettingsModule } from '../system-settings/system-settings.module';
import { ObjectStorageModule } from '../object-storage/object-storage.module';
import { VectorStoreModule } from '../vector-store/vector-store.module';
import { FeedItemsModule } from '../feed-items/feed-items.module';
import { JobCenterCoreModule } from '../job-center/job-center-core.module';
import { Monitor, MonitorSchema } from '../monitors/schemas/monitor.schema';
import { Source, SourceSchema } from '../sources/schemas/source.schema';
import { FeedItem, FeedItemSchema } from '../feed-items/schemas/feed-item.schema';
import { HengSession, HengSessionSchema } from './schemas/heng-session.schema';
import { HengToolsService } from './heng-tools.service';
import { HengAgentService } from './heng-agent.service';
import { HengSessionService } from './heng-session.service';
import { HengController } from './heng.controller';
import { MonitorsModule } from '../monitors/monitors.module';
import { SourcesModule } from '../sources/sources.module';
import { AlertModule } from '../intel-agent/alert/alert.module';
import { DevelopmentsModule } from '../intel-agent/developments/developments.module';
import { MonitorSubscriptionsModule } from '../monitor-subscriptions/monitor-subscriptions.module';
import { UserPreferencesModule } from '../users/user-preferences.module';

@Module({
  imports: [
    AuthGuardsModule,
    LlmModule,
    LlmProvidersModule,
    LoggerModule,
    SystemSettingsModule,
    ObjectStorageModule,
    VectorStoreModule,
    FeedItemsModule,
    JobCenterCoreModule,
    UserPreferencesModule,
    MonitorSubscriptionsModule,
    forwardRef(() => MonitorsModule),
    AlertModule,
    DevelopmentsModule,
    SourcesModule,
    MongooseModule.forFeature([
      { name: HengSession.name, schema: HengSessionSchema },
      { name: Monitor.name, schema: MonitorSchema },
      { name: Source.name, schema: SourceSchema },
      { name: FeedItem.name, schema: FeedItemSchema },
    ]),
  ],
  controllers: [HengController],
  providers: [HengToolsService, HengAgentService, HengSessionService],
  exports: [HengAgentService],
})
export class HengModule {}
