import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AdminGuard } from './guards/admin.guard';
import { OfficialMonitorsAdminService } from './official-monitors-admin.service';
import { AdminPatchOfficialMonitorDto } from './dto/admin-patch-official-monitor.dto';
import { AdminPromoteOfficialMonitorDto } from './dto/admin-promote-official-monitor.dto';
import { AdminPreviewOfficialI18nDto } from './dto/admin-preview-official-i18n.dto';
import { AdminReorderOfficialMonitorsDto } from './dto/admin-reorder-official-monitors.dto';
import { MonitorCoverService } from '../monitors/cover/monitor-cover.service';
import {
  MONITOR_COVER_UPLOAD_MAX_BYTES,
  isAllowedCoverUploadMime,
} from '../monitors/cover/monitor-cover-upload.util';

@Controller('admin/official-monitors')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminOfficialMonitorsController {
  constructor(
    private readonly officialMonitors: OfficialMonitorsAdminService,
    private readonly covers: MonitorCoverService,
  ) {}

  @Get()
  list() {
    return this.officialMonitors.list();
  }

  /** One-click translate title/description (no persist; for promote/edit forms) */
  @Post('preview-i18n')
  previewI18n(@Body() dto: AdminPreviewOfficialI18nDto) {
    return this.officialMonitors.previewI18n(dto);
  }

  /** Backfill: fill missing locale copy for all official monitors and persist */
  @Post('backfill-i18n')
  backfillI18n() {
    return this.officialMonitors.backfillI18n();
  }

  /** Upload custom cover to R2 (no persist; then patch coverImageUrl) */
  @Post('cover')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MONITOR_COVER_UPLOAD_MAX_BYTES },
      fileFilter: (_req, file, cb) => {
        if (isAllowedCoverUploadMime(file.mimetype)) cb(null, true);
        else cb(new BadRequestException('invalid_image_type') as Error, false);
      },
    }),
  )
  uploadCover(@UploadedFile() file: { buffer: Buffer; mimetype: string } | undefined) {
    if (!file?.buffer?.length) throw new BadRequestException('file_required');
    return this.covers.uploadCoverBuffer(file.buffer);
  }

  /** Promote existing site monitor to official (recommended) */
  @Post('promote')
  promote(@Body() dto: AdminPromoteOfficialMonitorDto) {
    return this.officialMonitors.promote(dto);
  }

  /** Reorder official catalog display order per array */
  @Post('reorder')
  reorder(@Body() dto: AdminReorderOfficialMonitorsDto) {
    return this.officialMonitors.reorder(dto.orderedIds);
  }

  @Post(':id/demote')
  demote(@Param('id') id: string) {
    return this.officialMonitors.demote(id);
  }

  @Patch(':id')
  patch(@Param('id') id: string, @Body() dto: AdminPatchOfficialMonitorDto) {
    return this.officialMonitors.patch(id, dto);
  }
}
