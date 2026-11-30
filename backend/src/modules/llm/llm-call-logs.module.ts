import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AdminGuard } from '../admin/guards/admin.guard';
import { LlmProvidersModule } from '../llm-providers/llm-providers.module';
import { AdminLlmCallLogsController } from './admin-llm-call-logs.controller';
import { LlmCallLogService } from './llm-call-log.service';
import { LlmCallLog, LlmCallLogSchema } from './schemas/llm-call-log.schema';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: LlmCallLog.name, schema: LlmCallLogSchema }]),
    LlmProvidersModule,
  ],
  controllers: [AdminLlmCallLogsController],
  providers: [LlmCallLogService, AdminGuard],
  exports: [LlmCallLogService],
})
export class LlmCallLogsModule {}
