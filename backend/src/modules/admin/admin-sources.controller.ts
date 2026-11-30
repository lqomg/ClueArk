import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Query, UploadedFile, UseGuards, UseInterceptors, ValidationPipe } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators';
import { AdminGuard } from './guards/admin.guard';
import { SourcesService } from '../sources/sources.service';
import { AdminCreateSourceDto } from './dto/admin-create-source.dto';
import { UpdateSourceDto } from '../sources/dto/update-source.dto';
import { BatchDeleteSourcesDto } from '../sources/dto/batch-delete.dto';
import { BatchUpdateSourcesEnabledDto } from '../sources/dto/batch-update-enabled.dto';
import { ResolveSocialUserDto } from './dto/resolve-social-user.dto';
import { ListAdminSourcesQueryDto } from './dto/list-admin-sources.query.dto';
import { ReindexSourceProfilesDto } from './dto/reindex-source-profiles.dto';
import { SOURCE_AVATAR_MAX_BYTES, isAllowedAvatarUploadMime } from '../sources/source-avatar.util';

@Controller('admin/sources')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminSourcesController {
  constructor(private readonly sourcesService: SourcesService) {}

  @Post('avatar')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: SOURCE_AVATAR_MAX_BYTES },
      fileFilter: (_req, file, cb) => {
        if (isAllowedAvatarUploadMime(file.mimetype)) cb(null, true);
        else cb(new BadRequestException('invalid_image_type') as Error, false);
      },
    }),
  )
  uploadAvatar(@UploadedFile() file: { buffer: Buffer; mimetype: string } | undefined) {
    if (!file?.buffer?.length) throw new BadRequestException('file_required');
    return this.sourcesService.uploadAvatarBuffer(file.buffer);
  }

  @Post('resolve-social-user')
  resolveSocialUser(@Body() dto: ResolveSocialUserDto) {
    return this.sourcesService.resolveSocialUser(dto.platform, dto.screenName);
  }

  /** Batch rebuild source_profiles embeddings (monitor semantic source pick); call until hasMore=false */
  @Post('reindex-profile-embeddings')
  reindexProfileEmbeddings(@Body() dto: ReindexSourceProfilesDto) {
    return this.sourcesService.adminReindexSourceProfilesBatch(dto);
  }

  @Get()
  list(@Query(new ValidationPipe({ transform: true, whitelist: true })) query: ListAdminSourcesQueryDto) {
    return this.sourcesService.adminList(query);
  }

  @Get('export/json')
  exportJson() {
    return this.sourcesService.adminExportJson();
  }

  @Post()
  create(@CurrentUser('userId') adminId: string, @Body() dto: AdminCreateSourceDto) {
    const { enabled, sortOrder, pollIntervalSec, ...rest } = dto;
    return this.sourcesService.adminCreate(adminId, {
      ...rest,
      enabled,
      sortOrder,
      pollIntervalSec,
    });
  }

  @Post('import/json')
  importJson(@CurrentUser('userId') adminId: string, @Body() body: unknown) {
    return this.sourcesService.adminImportJson(adminId, body);
  }

  @Post('batch-delete')
  batchDelete(@Body() dto: BatchDeleteSourcesDto) {
    return this.sourcesService.adminBatchSoftDelete(dto.ids);
  }

  @Post('batch-update-enabled')
  batchUpdateEnabled(@Body() dto: BatchUpdateSourcesEnabledDto) {
    return this.sourcesService.adminBatchUpdateEnabled(dto.ids, dto.enabled);
  }

  @Get(':id')
  one(@Param('id') id: string) {
    return this.sourcesService.adminGetOne(id);
  }

  @Patch(':id')
  update(@CurrentUser('userId') adminId: string, @Param('id') id: string, @Body() dto: UpdateSourceDto) {
    return this.sourcesService.adminUpdateAny(adminId, id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.sourcesService.adminSoftDelete(id);
  }
}
