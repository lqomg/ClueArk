import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { LlmProvidersModule } from '../llm-providers/llm-providers.module';
import { LlmCallLogsModule } from './llm-call-logs.module';
import { LlmRouterService } from './llm-router.service';

@Module({
  imports: [ConfigModule, LlmCallLogsModule, LlmProvidersModule],
  providers: [LlmRouterService],
  exports: [LlmRouterService, LlmCallLogsModule],
})
export class LlmModule {}
