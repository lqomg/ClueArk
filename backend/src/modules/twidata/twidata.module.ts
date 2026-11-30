import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FeedItemsModule } from '../feed-items/feed-items.module';
import { SOCIAL_UPSTREAM } from '../sources/adapters/social/social-upstream';
import { TwidataSocialUpstream } from '../sources/adapters/social/twidata.social-upstream';
import { Source, SourceSchema } from '../sources/schemas/source.schema';
import { Monitor, MonitorSchema } from '../monitors/schemas/monitor.schema';
import { SocialFetchService } from './social-fetch.service';
import { TwidataClient } from './twidata.client';
import { TwidataTruthService } from './twidata-truth.service';
import { TwidataXService } from './twidata-x.service';

@Module({
  imports: [
    FeedItemsModule,
    MongooseModule.forFeature([
      { name: Source.name, schema: SourceSchema },
      { name: Monitor.name, schema: MonitorSchema },
    ]),
  ],
  providers: [
    TwidataClient,
    TwidataXService,
    TwidataTruthService,
    TwidataSocialUpstream,
    { provide: SOCIAL_UPSTREAM, useExisting: TwidataSocialUpstream },
    SocialFetchService,
  ],
  exports: [
    TwidataClient,
    TwidataXService,
    TwidataTruthService,
    TwidataSocialUpstream,
    SOCIAL_UPSTREAM,
    SocialFetchService,
  ],
})
export class TwidataModule {}
