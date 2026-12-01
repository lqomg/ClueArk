import { Module } from '@nestjs/common';
import { TweetApiSocialUpstream } from '../sources/adapters/social/tweetapi.social-upstream';
import { TweetApiClient } from './tweetapi.client';
import { TweetApiXService } from './tweetapi-x.service';

@Module({
  providers: [TweetApiClient, TweetApiXService, TweetApiSocialUpstream],
  exports: [TweetApiClient, TweetApiXService, TweetApiSocialUpstream],
})
export class TweetApiModule {}
