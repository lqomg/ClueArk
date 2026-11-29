import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthGuardsModule } from '../auth/auth-guards.module';
import { LlmModule } from '../llm/llm.module';
import { ObjectStorageModule } from '../object-storage/object-storage.module';
import { Monitor, MonitorSchema } from '../monitors/schemas/monitor.schema';
import { Notification, NotificationSchema } from '../intel-agent/notifications/schemas/notification.schema';
import {
  MonitorGateDecision,
  MonitorGateDecisionSchema,
} from '../intel-agent/alert/schemas/monitor-gate-decision.schema';
import { Source, SourceSchema } from '../sources/schemas/source.schema';
import { FeedItem, FeedItemSchema } from './schemas/feed-item.schema';
import {
  FeedItemTranslation,
  FeedItemTranslationSchema,
} from './schemas/feed-item-translation.schema';
import {
  PlainTextTranslation,
  PlainTextTranslationSchema,
} from './schemas/plain-text-translation.schema';
import {
  MonitorDevelopment,
  MonitorDevelopmentSchema,
} from '../intel-agent/developments/schemas/monitor-development.schema';
import { FeedItemsUserController } from './feed-items-user.controller';
import { FeedIngestService } from './feed-ingest.service';
import { FeedItemTranslationService } from './feed-item-translation.service';
import { FeedItemUserService } from './feed-item-user.service';
import { FeedSimEmbeddingService } from './feed-sim-embedding.service';
import { FeedIncrementalClusterService } from './feed-incremental-cluster.service';
import { EvidenceImageService } from './evidence-image.service';
import { EvidenceImageRehostBackfillService } from './evidence-image-rehost-backfill.service';
import { AdminGuard } from '../admin/guards/admin.guard';
import { MonitorSubscriptionsModule } from '../monitor-subscriptions/monitor-subscriptions.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: FeedItem.name, schema: FeedItemSchema },
      { name: FeedItemTranslation.name, schema: FeedItemTranslationSchema },
      { name: PlainTextTranslation.name, schema: PlainTextTranslationSchema },
      { name: Source.name, schema: SourceSchema },
      { name: Monitor.name, schema: MonitorSchema },
      { name: Notification.name, schema: NotificationSchema },
      { name: MonitorGateDecision.name, schema: MonitorGateDecisionSchema },
      { name: MonitorDevelopment.name, schema: MonitorDevelopmentSchema },
    ]),
    AuthGuardsModule,
    LlmModule,
    ObjectStorageModule,
    MonitorSubscriptionsModule,
  ],
  controllers: [FeedItemsUserController],
  providers: [
    FeedIngestService,
    FeedItemTranslationService,
    FeedItemUserService,
    FeedSimEmbeddingService,
    FeedIncrementalClusterService,
    EvidenceImageService,
    EvidenceImageRehostBackfillService,
    AdminGuard,
  ],
  exports: [
    FeedIngestService,
    FeedItemTranslationService,
    FeedIncrementalClusterService,
    FeedSimEmbeddingService,
    EvidenceImageService,
    EvidenceImageRehostBackfillService,
    ObjectStorageModule,
  ],
})
export class FeedItemsModule {}
