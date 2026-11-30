import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { AcceptLanguageResolver, HeaderResolver, I18nModule, QueryResolver } from 'nestjs-i18n';
import { join } from 'path';
import { VectorStoreModule } from './modules/vector-store/vector-store.module';
import { JobCenterCoreModule } from './modules/job-center/job-center-core.module';
import { JobCenterWorkerModule } from './modules/job-center/job-center-worker.module';
import { MonitorPipelineModule } from './modules/monitor-pipeline/monitor-pipeline.module';
import { NotificationsModule } from './modules/intel-agent/notifications/notifications.module';
import { FeedItemsModule } from './modules/feed-items/feed-items.module';
import { MonitorsModule } from './modules/monitors/monitors.module';
import { HengModule } from './modules/heng/heng.module';
import { LlmModule } from './modules/llm/llm.module';
import { LlmProvidersModule } from './modules/llm-providers/llm-providers.module';
import { UsersModule } from './modules/users/users.module';
import { UserPreferencesModule } from './modules/users/user-preferences.module';
import { LoggerModule } from './modules/logger/logger.module';
import { SystemSettingsModule } from './modules/system-settings/system-settings.module';
import { buildMongoConnectionString } from './common/config/mongo.config';

@Module({
  imports: [
    I18nModule.forRoot({
      fallbackLanguage: 'en',
      fallbacks: {
        'en-*': 'en',
        'zh': 'zh-CN',
        'zh-*': 'zh-CN',
        'ja': 'ja',
        'ja-*': 'ja',
        'ko': 'ko',
        'ko-*': 'ko',
      },
      loaderOptions: {
        path: join(__dirname, '/i18n/'),
        watch: process.env.NODE_ENV !== 'production',
      },
      resolvers: [
        new HeaderResolver(['x-lang', 'lang']),
        new AcceptLanguageResolver(),
        new QueryResolver(['lang']),
      ],
    }),
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [`.env.${process.env.NODE_ENV || 'development'}`, '.env'],
    }),
    LoggerModule,
    SystemSettingsModule,
    MongooseModule.forRoot(buildMongoConnectionString()),
    VectorStoreModule,
    JobCenterCoreModule,
    UserPreferencesModule,
    LlmProvidersModule,
    LlmModule,
    UsersModule,
    FeedItemsModule,
    NotificationsModule,
    MonitorPipelineModule,
    MonitorsModule,
    HengModule,
    JobCenterWorkerModule,
  ],
})
export class WorkerModule {}
