import { Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AdminPushReplayService } from '../job-center/admin-push-replay.service';
import { AdminGuard } from './guards/admin.guard';
import { NotificationsService } from '../intel-agent/notifications/notifications.service';
import { NotificationsAdminService } from './notifications-admin.service';
import { ListAdminAlertNotificationsQueryDto } from './dto/list-admin-alert-notifications.query.dto';

@Controller('admin/notifications')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminNotificationsController {
  constructor(
    private readonly notificationsAdmin: NotificationsAdminService,
    private readonly notifications: NotificationsService,
    private readonly pushReplay: AdminPushReplayService,
  ) {}

  @Get('alerts')
  listAlerts(@Query() query: ListAdminAlertNotificationsQueryDto) {
    return this.notificationsAdmin.listAlerts(query);
  }

  @Post(':id/replay-push')
  replayPush(@Param('id') id: string) {
    return this.pushReplay.replayFromNotification(id);
  }

  /** Replay WebSocket/SSE realtime delivery (desktop_ws, web); does not trigger FCM. */
  @Post(':id/replay-realtime')
  replayRealtime(@Param('id') id: string) {
    return this.notifications.replayRealtimeDelivery(id);
  }
}
