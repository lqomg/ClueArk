import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Logger,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { CurrentUser } from '../auth/decorators';
import type { JwtValidatedUser } from '../auth/strategies/jwt.strategy';
import { MonitorsService } from './monitors.service';
import { ListMonitorsQueryDto } from './dto/list-monitors.query.dto';
import { PatchMonitorEmailPreferenceDto } from './dto/patch-monitor-email-preference.dto';
import { PatchMonitorNotifyPolicyDto } from './dto/patch-monitor-notify-policy.dto';
import { PatchMonitorSubscriptionDto } from './dto/patch-monitor-subscription.dto';
import { SystemSettingsService } from '../system-settings/system-settings.service';
import {
  resolveActiveUiLocale,
  resolveViewerLocale,
  type ViewerRequestHeaders,
} from '../../common/utils/viewer-context.util';

@Controller('monitors')
export class MonitorsController {
  private readonly logger = new Logger(MonitorsController.name);

  constructor(
    private readonly monitorsService: MonitorsService,
    private readonly systemSettings: SystemSettingsService,
  ) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  list(@CurrentUser('userId') userId: string, @Query() query: ListMonitorsQueryDto) {
    this.logger.log(
      `GET /monitors list userId=${userId} recentHours=${query.recentHours ?? 'default'} includePreview=${query.includePreview === true}`,
    );
    return this.monitorsService.listForUser(userId, query.recentHours, query.includePreview === true);
  }

  /** 选题门禁：是否已有可读监控（须在 :id 之前） */
  @Get('has-any')
  @UseGuards(JwtAuthGuard)
  hasAny(@CurrentUser('userId') userId: string) {
    this.logger.log(`GET /monitors/has-any userId=${userId}`);
    return this.monitorsService.hasReadableForUser(userId);
  }

  /** 官方监控订阅目录（须在 :id 路由之前）；访客可读 */
  @Get('official')
  @UseGuards(OptionalJwtAuthGuard)
  listOfficial(
    @CurrentUser() user: JwtValidatedUser | null,
    @Headers() headers: ViewerRequestHeaders,
  ) {
    const app = this.systemSettings.getCached().app;
    // 公开目录跟当前界面语言，不用账号偏好盖掉官网临时切换
    const locale = resolveActiveUiLocale(headers, app.defaultLocale);
    const userId = user?.userId ?? null;
    this.logger.log(`GET /monitors/official userId=${userId ?? 'guest'} locale=${locale}`);
    return this.monitorsService.listOfficialCatalog(userId, locale);
  }

  @Get(':id/create-status')
  @UseGuards(OptionalJwtAuthGuard)
  getCreateStatus(@CurrentUser() user: JwtValidatedUser | null, @Param('id') id: string) {
    const userId = user?.userId ?? null;
    this.logger.log(`GET /monitors/:id/create-status monitorId=${id} userId=${userId ?? 'guest'}`);
    return this.monitorsService.getCreateStatus(id, userId);
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  getOne(
    @CurrentUser() user: JwtValidatedUser | null,
    @Param('id') id: string,
    @Headers() headers: ViewerRequestHeaders,
  ) {
    const app = this.systemSettings.getCached().app;
    const locale = resolveViewerLocale(user, headers, app.defaultLocale);
    const userId = user?.userId ?? null;
    this.logger.log(`GET /monitors/:id monitorId=${id} userId=${userId ?? 'guest'}`);
    return this.monitorsService.getOne(id, userId, locale);
  }

  @Patch(':id/email-preference')
  @UseGuards(JwtAuthGuard)
  patchEmailPreference(
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body() dto: PatchMonitorEmailPreferenceDto,
  ) {
    this.logger.log(
      `PATCH /monitors/:id/email-preference monitorId=${id} userId=${userId} on=${dto.emailOnDevelopmentUpdate}`,
    );
    return this.monitorsService.patchEmailPreference(id, userId, dto.emailOnDevelopmentUpdate);
  }

  @Patch(':id/notify-policy')
  @UseGuards(JwtAuthGuard)
  patchNotifyPolicy(
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body() dto: PatchMonitorNotifyPolicyDto,
  ) {
    this.logger.log(
      `PATCH /monitors/:id/notify-policy monitorId=${id} userId=${userId} policy=${dto.notifyPolicy}`,
    );
    return this.monitorsService.patchNotifyPolicy(id, userId, dto.notifyPolicy);
  }

  @Post(':id/subscribe')
  @UseGuards(JwtAuthGuard)
  subscribe(@CurrentUser('userId') userId: string, @Param('id') id: string) {
    this.logger.log(`POST /monitors/:id/subscribe monitorId=${id} userId=${userId}`);
    return this.monitorsService.subscribe(id, userId);
  }

  @Patch(':id/subscription')
  @UseGuards(JwtAuthGuard)
  patchSubscription(
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body() dto: PatchMonitorSubscriptionDto,
  ) {
    this.logger.log(
      `PATCH /monitors/:id/subscription monitorId=${id} userId=${userId} muted=${dto.muted} pushOnUpdate=${dto.pushOnDevelopmentUpdate} emailOnUpdate=${dto.emailOnDevelopmentUpdate}`,
    );
    return this.monitorsService.patchSubscription(id, userId, {
      muted: dto.muted,
      pushOnDevelopmentUpdate: dto.pushOnDevelopmentUpdate,
      emailOnDevelopmentUpdate: dto.emailOnDevelopmentUpdate,
    });
  }

  @Delete(':id/subscription')
  @UseGuards(JwtAuthGuard)
  unsubscribe(@CurrentUser('userId') userId: string, @Param('id') id: string) {
    this.logger.log(`DELETE /monitors/:id/subscription monitorId=${id} userId=${userId}`);
    return this.monitorsService.unsubscribe(id, userId);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  remove(@CurrentUser('userId') userId: string, @Param('id') id: string) {
    this.logger.log(`DELETE /monitors/:id monitorId=${id} userId=${userId}`);
    return this.monitorsService.softDelete(id, userId);
  }
}
