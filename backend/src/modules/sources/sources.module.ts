import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthCoreModule } from '../auth/auth-core.module';
import { FeedItemsModule } from '../feed-items/feed-items.module';
import { LlmModule } from '../llm/llm.module';
import { ObjectStorageModule } from '../object-storage/object-storage.module';
import { MonitorsModule } from '../monitors/monitors.module';
import { TwidataModule } from '../twidata/twidata.module';
import { SOURCE_INGEST_ADAPTERS } from './adapters/source-ingest.adapter';
import { SourceAdapterRegistry } from './adapters/source-adapter.registry';
import { RssSourceAdapter } from './adapters/rss.source-adapter';
import { WebSourceAdapter } from './adapters/web.source-adapter';
import { SocialSourceAdapter } from './adapters/social.source-adapter';
import { SOCIAL_PLATFORM_HANDLERS } from './adapters/social/social-platform.handler';
import { SocialPlatformRegistry } from './adapters/social/social-platform.registry';
import { XPlatformHandler } from './adapters/social/x.platform-handler';
import { TruthSocialPlatformHandler } from './adapters/social/truthsocial.platform-handler';
import { Source, SourceSchema } from './schemas/source.schema';
import { SourcesService } from './sources.service';
import { UrlFetchService } from './url-fetch.service';

import { SocialXResolverService } from './social-x-resolver.service';
import { SocialTruthResolverService } from './social-truth-resolver.service';
import { SocialSourceProfileEnrichmentService } from './social-source-profile-enrichment.service';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Source.name, schema: SourceSchema }]),
    AuthCoreModule,
    FeedItemsModule,
    LlmModule,
    ObjectStorageModule,
    TwidataModule,
    forwardRef(() => MonitorsModule),
  ],
  providers: [
    UrlFetchService,
    SourcesService,
    SocialXResolverService,
    SocialTruthResolverService,
    SocialSourceProfileEnrichmentService,
    XPlatformHandler,
    TruthSocialPlatformHandler,
    {
      provide: SOCIAL_PLATFORM_HANDLERS,
      useFactory: (x: XPlatformHandler, truth: TruthSocialPlatformHandler) => [x, truth],
      inject: [XPlatformHandler, TruthSocialPlatformHandler],
    },
    SocialPlatformRegistry,
    RssSourceAdapter,
    WebSourceAdapter,
    SocialSourceAdapter,
    {
      provide: SOURCE_INGEST_ADAPTERS,
      useFactory: (rss: RssSourceAdapter, web: WebSourceAdapter, social: SocialSourceAdapter) => [
        rss,
        web,
        social,
      ],
      inject: [RssSourceAdapter, WebSourceAdapter, SocialSourceAdapter],
    },
    SourceAdapterRegistry,
  ],
  exports: [
    SourcesService,
    SocialXResolverService,
    SocialTruthResolverService,
    UrlFetchService,
    SourceAdapterRegistry,
    SocialPlatformRegistry,
  ],
})
export class SourcesModule {}
