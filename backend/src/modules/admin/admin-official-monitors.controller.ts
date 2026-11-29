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

  /** 一键补译标题/描述（不落库，供 promote/编辑表单） */
  @Post('preview-i18n')
  previewI18n(@Body() dto: AdminPreviewOfficialI18nDto) {
    return this.officialMonitors.previewI18n(dto);
  }

  /** 存量补译：给全部官方专题补全缺失语言文案并落库 */
  @Post('backfill-i18n')
  backfillI18n() {
    return this.officialMonitors.backfillI18n();
  }

  /** 上传自定义封面到 R2（不落库；随后 patch coverImageUrl） */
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

  /** 从全站已有监控设为官方（推荐） */
  @Post('promote')
  promote(@Body() dto: AdminPromoteOfficialMonitorDto) {
    return this.officialMonitors.promote(dto);
  }

  /** 按数组顺序重排官方目录展示顺序 */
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
