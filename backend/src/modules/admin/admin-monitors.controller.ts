import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards, BadRequestException } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators';
import { AdminGuard } from './guards/admin.guard';
import { MonitorsAdminService } from './monitors-admin.service';
import { GateDecisionService } from '../intel-agent/alert/gate-decision.service';
import { DevelopmentsConsolidateService } from '../intel-agent/alert/developments-consolidate.service';
import { ListAdminMonitorsQueryDto } from './dto/list-admin-monitors.query.dto';
import { ListGateDecisionsQueryDto } from '../intel-agent/alert/dto/list-gate-decisions.query.dto';
import { PreviewDevelopmentConsolidationsQueryDto } from './dto/preview-development-consolidations.query.dto';
import { ApplyDevelopmentConsolidationsDto } from './dto/apply-development-consolidations.dto';
import { PatchMonitorSourcesDto } from '../monitors/dto/patch-monitor-sources.dto';
import { PatchMonitorTopicScopeDto } from '../monitors/dto/patch-monitor-topic-scope.dto';
import { PatchMonitorTuningDto } from './dto/patch-monitor-tuning.dto';
@Controller('admin/monitors')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminMonitorsController {
  constructor(
    private readonly monitorsAdmin: MonitorsAdminService,
    private readonly gateDecisions: GateDecisionService,
    private readonly developmentsConsolidate: DevelopmentsConsolidateService,
  ) {}

  @Get()
  list(@Query() query: ListAdminMonitorsQueryDto) {
    return this.monitorsAdmin.list(query);
  }

  @Get(':id/ops-overview')
  getOpsOverview(@Param('id') id: string) {
    return this.monitorsAdmin.getOpsOverview(id);
  }

  @Get(':id/gate-decisions')
  listGateDecisions(@Param('id') id: string, @Query() query: ListGateDecisionsQueryDto) {
    return this.gateDecisions.listForMonitor(id, {
      page: query.page,
      pageSize: query.pageSize,
      recentHours: query.recentHours,
      action: query.action,
    });
  }

  @Get(':id/development-consolidations')
  previewDevelopmentConsolidations(
    @Param('id') id: string,
    @Query() query: PreviewDevelopmentConsolidationsQueryDto,
  ) {
    return this.developmentsConsolidate.preview(id, { grayZone: query.grayZone === true });
  }

  @Post(':id/development-consolidations')
  applyDevelopmentConsolidations(
    @Param('id') id: string,
    @Body() dto: ApplyDevelopmentConsolidationsDto,
  ) {
    if (dto.confirm !== true) {
      throw new BadRequestException('confirm_required');
    }
    return this.developmentsConsolidate.apply(id, { grayZone: dto.grayZone === true });
  }

  @Get(':id/tuning')
  getTuning(@Param('id') id: string) {
    return this.monitorsAdmin.getTuning(id);
  }

  @Get(':id')
  getOne(@Param('id') id: string) {
    return this.monitorsAdmin.getOne(id);
  }

  @Patch(':id/sources')
  patchSources(
    @CurrentUser('userId') adminUserId: string,
    @Param('id') id: string,
    @Body() dto: PatchMonitorSourcesDto,
  ) {
    return this.monitorsAdmin.patchSources(id, adminUserId, dto);
  }

  @Patch(':id/topic-scope')
  patchTopicScope(
    @CurrentUser('userId') adminUserId: string,
    @Param('id') id: string,
    @Body() dto: PatchMonitorTopicScopeDto,
  ) {
    return this.monitorsAdmin.patchTopicScope(id, adminUserId, dto);
  }

  @Patch(':id/tuning')
  patchTuning(
    @CurrentUser('userId') adminUserId: string,
    @Param('id') id: string,
    @Body() dto: PatchMonitorTuningDto,
  ) {
    return this.monitorsAdmin.patchTuning(id, adminUserId, dto);
  }

  @Post(':id/rebuild-vector')
  rebuildVector(@Param('id') id: string) {
    return this.monitorsAdmin.rebuildVector(id);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.monitorsAdmin.softDelete(id);
  }
}
