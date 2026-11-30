import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthGuardsModule } from '../../auth/auth-guards.module';
import { FeedItemsModule } from '../../feed-items/feed-items.module';
import { MonitorsModule } from '../../monitors/monitors.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { JobCenterCoreModule } from '../../job-center/job-center-core.module';
import { ObjectStorageModule } from '../../object-storage/object-storage.module';
import { FeedItem, FeedItemSchema } from '../../feed-items/schemas/feed-item.schema';
import { Monitor, MonitorSchema } from '../../monitors/schemas/monitor.schema';
import { Source, SourceSchema } from '../../sources/schemas/source.schema';
import { Job, JobSchema } from '../../job-center/schemas/job.schema';
import { MonitorAlert, MonitorAlertSchema } from './schemas/monitor-alert.schema';
import {
  MonitorGateDecision,
  MonitorGateDecisionSchema,
} from './schemas/monitor-gate-decision.schema';
import { AlertsService } from './alerts.service';
import { AlertNotificationService } from './alert-notification.service';
import { AlertTranslatedQuoteService } from './alert-translated-quote.service';
import { AlertEvaluateService } from './alert-evaluate.service';
import { GateDecisionService } from './gate-decision.service';
import { AuthorDevelopmentService } from './author-development.service';
import { DevelopmentsConsolidateService } from './developments-consolidate.service';
import { AlertDerivedMetricsService } from './alert-derived-metrics.service';
import { VectorStoreModule } from '../../vector-store/vector-store.module';
import { LlmModule } from '../../llm/llm.module';
import {
  MonitorDevelopment,
  MonitorDevelopmentSchema,
} from '../developments/schemas/monitor-development.schema';
import { DevelopmentsModule } from '../developments/developments.module';
import { MonitorSubscriptionsModule } from '../../monitor-subscriptions/monitor-subscriptions.module';
import { UserPreferencesModule } from '../../users/user-preferences.module';
import { AlertFanoutService } from './alert-fanout.service';
import { MonitorCandidateRecallService } from './monitor-candidate-recall.service';
import { CreationBaselineService } from './creation-baseline.service';
@Module({
  imports: [
    AuthGuardsModule,
    FeedItemsModule,
    NotificationsModule,
    JobCenterCoreModule,
    ObjectStorageModule,
    VectorStoreModule,
    LlmModule,
    DevelopmentsModule,
    MonitorSubscriptionsModule,
    UserPreferencesModule,
    forwardRef(() => MonitorsModule),
    MongooseModule.forFeature([
      { name: MonitorAlert.name, schema: MonitorAlertSchema },
      { name: MonitorGateDecision.name, schema: MonitorGateDecisionSchema },
      { name: FeedItem.name, schema: FeedItemSchema },
      { name: Monitor.name, schema: MonitorSchema },
      { name: Source.name, schema: SourceSchema },
      { name: Job.name, schema: JobSchema },
      { name: MonitorDevelopment.name, schema: MonitorDevelopmentSchema },
    ]),
  ],
  providers: [
    AlertsService,
    AlertNotificationService,
    AlertTranslatedQuoteService,
    AlertFanoutService,
    AlertEvaluateService,
    AlertDerivedMetricsService,
    GateDecisionService,
    AuthorDevelopmentService,
    DevelopmentsConsolidateService,
    MonitorCandidateRecallService,
    CreationBaselineService,
  ],
  exports: [
    AlertsService,
    AlertNotificationService,
    AlertTranslatedQuoteService,
    AlertFanoutService,
    AlertEvaluateService,
    AlertDerivedMetricsService,
    GateDecisionService,
    AuthorDevelopmentService,
    DevelopmentsConsolidateService,
    MonitorCandidateRecallService,
    CreationBaselineService,
  ],
})
export class AlertModule {}
