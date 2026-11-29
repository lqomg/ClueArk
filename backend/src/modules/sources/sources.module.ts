import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthCoreModule } from '../auth/auth-core.module';
import { FeedItemsModule } from '../feed-items/feed-items.module';
import { LlmModule } from '../llm/llm.module';
import { ObjectStorageModule } from '../object-storage/object-storage.module';
import { MonitorsModule } from '../monitors/monitors.module';
import { TwidataModule } from '../twidata/twidata.module';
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
  ],
  exports: [SourcesService, SocialXResolverService, SocialTruthResolverService, UrlFetchService],
})
export class SourcesModule {}
