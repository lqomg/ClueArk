import { Module } from '@nestjs/common';
import { LlmProvidersService } from './llm-providers.service';

@Module({
  providers: [LlmProvidersService],
  exports: [LlmProvidersService],
})
export class LlmProvidersModule {}
