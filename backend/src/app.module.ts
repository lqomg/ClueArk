import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';

import { ConfigModule } from '@nestjs/config';

import { MongooseModule } from '@nestjs/mongoose';

import { ThrottlerModule } from '@nestjs/throttler';

import { AuthModule } from './modules/auth/auth.module';

import { UsersModule } from './modules/users/users.module';
import { UserPreferencesModule } from './modules/users/user-preferences.module';

import { SourcesModule } from './modules/sources/sources.module';

import { FeedItemsModule } from './modules/feed-items/feed-items.module';

import { TwidataModule } from './modules/twidata/twidata.module';
import { LlmProvidersModule } from './modules/llm-providers/llm-providers.module';
import { LlmCallLogsModule } from './modules/llm/llm-call-logs.module';

import { AdminModule } from './modules/admin/admin.module';
import { SystemSettingsModule } from './modules/system-settings/system-settings.module';
import { MonitorsModule } from './modules/monitors/monitors.module';
import { HengModule } from './modules/heng/heng.module';

import { MonitorSubscriptionsModule } from './modules/monitor-subscriptions/monitor-subscriptions.module';

import { LoggerModule } from './modules/logger/logger.module';

import { HttpLoggerMiddleware } from './common/middleware/http-logger.middleware';

import { LoggerService } from './modules/logger/logger.service';

import { HealthController } from './common/health.controller';

import { HealthService } from './common/health.service';

import { VectorStoreModule } from './modules/vector-store/vector-store.module';

import { JobCenterCoreModule } from './modules/job-center/job-center-core.module';

import { NotificationsModule } from './modules/intel-agent/notifications/notifications.module';

import { DevicesModule } from './modules/devices/devices.module';

import { AlertModule } from './modules/intel-agent/alert/alert.module';
import { DevelopmentsModule } from './modules/intel-agent/developments/developments.module';
import { AcceptLanguageResolver, HeaderResolver, I18nModule, QueryResolver } from 'nestjs-i18n';

import { join } from 'path';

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

        watch: true,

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

    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: 60,
      },
    ]),

    LoggerModule,

    MongooseModule.forRoot(buildMongoConnectionString()),

    VectorStoreModule,

    JobCenterCoreModule,

    UserPreferencesModule,

    NotificationsModule,

    DevicesModule,

    AlertModule,

    DevelopmentsModule,

    UsersModule,

    AuthModule,

    SourcesModule,

    FeedItemsModule,

    TwidataModule,

    LlmProvidersModule,

    LlmCallLogsModule,

    MonitorsModule,
    HengModule,

    MonitorSubscriptionsModule,

    SystemSettingsModule,

    AdminModule,

  ],

  controllers: [HealthController],

  providers: [LoggerService, HealthService],

  exports: [LoggerService],

})

export class AppModule implements NestModule {

  configure(consumer: MiddlewareConsumer) {

    consumer.apply(HttpLoggerMiddleware).forRoutes('*');

  }

}
