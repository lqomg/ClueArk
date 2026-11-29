import { Controller, Get, NotFoundException, Param, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AdminGuard } from '../admin/guards/admin.guard';
import { LlmProvidersService } from '../llm-providers/llm-providers.service';
import { ListLlmCallLogsQueryDto } from './dto/list-llm-call-logs.query.dto';
import { buildAdminLlmCallLogFilter } from './llm-call-log-list.util';
import { LlmCallLogService } from './llm-call-log.service';
import {
  collectProviderSlugsFromCallLogs,
  toAdminLlmCallLogDto,
} from './llm-call-log.presenter';

@Controller('admin/llm-call-logs')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminLlmCallLogsController {
  constructor(
    private readonly callLogs: LlmCallLogService,
    private readonly llmProviders: LlmProvidersService,
  ) {}

  @Get()
  async list(@Query() q: ListLlmCallLogsQueryDto) {
    const filter = buildAdminLlmCallLogFilter(q);
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 30;
    const { items, total } = await this.callLogs.list(filter, page, pageSize);
    const labelBySlug = await this.llmProviders.getLabelsBySlugs(
      collectProviderSlugsFromCallLogs(items),
    );

    return {
      items: items.map((row) =>
        toAdminLlmCallLogDto(row, labelBySlug.get(row.providerSlug) ?? row.providerSlug),
      ),
      total,
      page,
      pageSize,
    };
  }

  @Get(':id')
  async one(@Param('id') id: string) {
    const row = await this.callLogs.findById(id);
    if (!row) throw new NotFoundException('llm_call_log_not_found');
    const labelBySlug = await this.llmProviders.getLabelsBySlugs([row.providerSlug]);
    return toAdminLlmCallLogDto(row, labelBySlug.get(row.providerSlug) ?? row.providerSlug);
  }
}
