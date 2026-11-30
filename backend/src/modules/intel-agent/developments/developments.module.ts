import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthGuardsModule } from '../../auth/auth-guards.module';
import { MonitorsModule } from '../../monitors/monitors.module';
import { LlmModule } from '../../llm/llm.module';
import { FeedItem, FeedItemSchema } from '../../feed-items/schemas/feed-item.schema';
import { Monitor, MonitorSchema } from '../../monitors/schemas/monitor.schema';
import { Source, SourceSchema } from '../../sources/schemas/source.schema';
import { ObjectStorageModule } from '../../object-storage/object-storage.module';
import {
  MonitorAlert,
  MonitorAlertSchema,
} from '../alert/schemas/monitor-alert.schema';
import {
  MonitorDevelopment,
  MonitorDevelopmentSchema,
} from './schemas/monitor-development.schema';
import { DevelopmentsService } from './developments.service';
import { DevelopmentsLocaleBackfillService } from './developments-locale-backfill.service';
import { DevelopmentsTitleRewriteService } from './developments-title-rewrite.service';
import { DevelopmentsReadLocalizationService } from './developments-read-localization.service';
import { DevelopmentsLocalizeJobService } from './developments-localize-job.service';
import { DevelopmentsController } from './developments.controller';
import { HomeFeedController } from './home-feed.controller';
import { FeedItemsModule } from '../../feed-items/feed-items.module';
import { VectorStoreModule } from '../../vector-store/vector-store.module';
import { JobCenterCoreModule } from '../../job-center/job-center-core.module';
import { UserPreferencesModule } from '../../users/user-preferences.module';
import {
  DevelopmentTranslation,
  DevelopmentTranslationSchema,
} from './schemas/development-translation.schema';
import {
  MonitorReadCursor,
  MonitorReadCursorSchema,
} from './schemas/monitor-read-cursor.schema';
import { MonitorReadCursorService } from './monitor-read-cursor.service';
import { MorningBriefingService } from './morning-briefing.service';

@Module({
  imports: [
    AuthGuardsModule,
    LlmModule,
    FeedItemsModule,
    VectorStoreModule,
    JobCenterCoreModule,
    UserPreferencesModule,
    ObjectStorageModule,
    forwardRef(() => MonitorsModule),
    MongooseModule.forFeature([
      { name: MonitorDevelopment.name, schema: MonitorDevelopmentSchema },
      { name: DevelopmentTranslation.name, schema: DevelopmentTranslationSchema },
      { name: MonitorReadCursor.name, schema: MonitorReadCursorSchema },
      { name: MonitorAlert.name, schema: MonitorAlertSchema },
      { name: FeedItem.name, schema: FeedItemSchema },
      { name: Monitor.name, schema: MonitorSchema },
      { name: Source.name, schema: SourceSchema },
    ]),
  ],
  controllers: [DevelopmentsController, HomeFeedController],
  providers: [
    DevelopmentsService,
    DevelopmentsLocaleBackfillService,
    DevelopmentsTitleRewriteService,
    DevelopmentsReadLocalizationService,
    DevelopmentsLocalizeJobService,
    MonitorReadCursorService,
    MorningBriefingService,
  ],
  exports: [
    DevelopmentsService,
    DevelopmentsLocaleBackfillService,
    DevelopmentsTitleRewriteService,
    DevelopmentsReadLocalizationService,
    DevelopmentsLocalizeJobService,
    MonitorReadCursorService,
    MorningBriefingService,
  ],
})
export class DevelopmentsModule {}
