import {
  Controller,
  Get,
  Headers,
  Logger,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../../auth/guards/optional-jwt-auth.guard';
import { CurrentUser } from '../../auth/decorators';
import type { JwtValidatedUser } from '../../auth/strategies/jwt.strategy';
import { MonitorsService } from '../../monitors/monitors.service';
import { UserPreferencesService } from '../../users/user-preferences.service';
import { SystemSettingsService } from '../../system-settings/system-settings.service';
import type { SupportedLocale } from '../../../common/utils/locale.utils';
import {
  resolveViewerLocale,
  type ViewerRequestHeaders,
} from '../../../common/utils/viewer-context.util';
import { DevelopmentsService, type DevelopmentListItem } from './developments.service';
import { DevelopmentsReadLocalizationService } from './developments-read-localization.service';
import { DevelopmentsLocalizeJobService } from './developments-localize-job.service';
import { MonitorReadCursorService } from './monitor-read-cursor.service';
import { ListDevelopmentsQueryDto } from './dto/list-developments.query.dto';

@Controller('monitors/:monitorId')
export class DevelopmentsController {
  private readonly logger = new Logger(DevelopmentsController.name);

  constructor(
    private readonly developments: DevelopmentsService,
    private readonly localization: DevelopmentsReadLocalizationService,
    private readonly localizeJob: DevelopmentsLocalizeJobService,
    private readonly userPreferences: UserPreferencesService,
    private readonly monitors: MonitorsService,
    private readonly readCursors: MonitorReadCursorService,
    private readonly systemSettings: SystemSettingsService,
  ) {}

  private async viewerLocale(
    user: JwtValidatedUser | null | undefined,
    headers: ViewerRequestHeaders,
  ): Promise<SupportedLocale> {
    const app = this.systemSettings.getCached().app;
    const fromHeaders = resolveViewerLocale(user, headers, app.defaultLocale);
    if (user?.userId && !user.locale) {
      return this.userPreferences.getLocaleOrDefault(user.userId);
    }
    return fromHeaders;
  }

  /** Read path must not block on LLM: on cache miss async warmup (logged-in users only) */
  private enqueueLocalizeMisses(
    items: DevelopmentListItem[],
    locale: string,
    userId: string | null,
  ): void {
    if (!userId || !items.length) return;
    void this.localizeJob.enqueueMissingForViewer(items, locale).catch((err) => {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `developments_localize_enqueue_fail userId=${userId} err=${msg.slice(0, 120)}`,
      );
    });
  }

  @Post('read-cursor')
  @UseGuards(JwtAuthGuard)
  async markRead(
    @CurrentUser('userId') userId: string,
    @Param('monitorId') monitorId: string,
  ) {
    await this.monitors.assertReadable(monitorId, userId);
    await this.readCursors.markTopicRead(userId, monitorId);
    return { ok: true, lastReadAt: new Date().toISOString() };
  }

  @Get('developments')
  @UseGuards(OptionalJwtAuthGuard)
  async list(
    @CurrentUser() user: JwtValidatedUser | null,
    @Param('monitorId') monitorId: string,
    @Query() query: ListDevelopmentsQueryDto,
    @Headers() headers: ViewerRequestHeaders,
  ) {
    const userId = user?.userId ?? null;
    await this.monitors.assertReadableIntelligenceReady(monitorId, userId);
    const locale = await this.viewerLocale(user, headers);
    const result = await this.developments.listForMonitor(monitorId, {
      page: query.page,
      pageSize: query.pageSize,
      recentHours: query.recentHours,
    });
    const items = await this.localization.localizeDevelopments(
      result.items,
      locale,
      { userId: userId ?? undefined, monitorId },
      { waitForLlm: false },
    );
    this.enqueueLocalizeMisses(items, locale, userId);
    return { ...result, items };
  }

  @Get('developments/by-alert/:alertId')
  @UseGuards(OptionalJwtAuthGuard)
  async getByAlert(
    @CurrentUser() user: JwtValidatedUser | null,
    @Param('monitorId') monitorId: string,
    @Param('alertId') alertId: string,
    @Headers() headers: ViewerRequestHeaders,
  ) {
    const userId = user?.userId ?? null;
    await this.monitors.assertReadableIntelligenceReady(monitorId, userId);
    const item = await this.developments.getByAlertIdOrThrow(monitorId, alertId);
    const locale = await this.viewerLocale(user, headers);
    const [localized] = await this.localization.localizeDevelopments(
      [item],
      locale,
      { userId: userId ?? undefined, monitorId },
      { waitForLlm: false },
    );
    this.enqueueLocalizeMisses([localized], locale, userId);
    return localized;
  }

  @Get('developments/:developmentId')
  @UseGuards(OptionalJwtAuthGuard)
  async getOne(
    @CurrentUser() user: JwtValidatedUser | null,
    @Param('monitorId') monitorId: string,
    @Param('developmentId') developmentId: string,
    @Headers() headers: ViewerRequestHeaders,
  ) {
    const userId = user?.userId ?? null;
    await this.monitors.assertReadableIntelligenceReady(monitorId, userId);
    const item = await this.developments.getOneOrThrow(monitorId, developmentId);
    const locale = await this.viewerLocale(user, headers);
    const [localized] = await this.localization.localizeDevelopments(
      [item],
      locale,
      { userId: userId ?? undefined, monitorId },
      { waitForLlm: false },
    );
    this.enqueueLocalizeMisses([localized], locale, userId);
    return localized;
  }
}
