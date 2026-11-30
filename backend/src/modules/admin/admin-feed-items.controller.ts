import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { IsISO8601, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AdminGuard } from './guards/admin.guard';
import { FeedItemsAdminService } from './feed-items-admin.service';
import { ListAdminFeedItemsQueryDto } from './dto/list-admin-feed-items.query.dto';

class ReindexFeedEmbeddingsBodyDto {
  @IsOptional()
  @IsISO8601()
  publishedAfter?: string;

  @IsOptional()
  @IsISO8601()
  publishedBefore?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  batchLimit?: number;

  @IsOptional()
  @IsString()
  afterId?: string;
}

@Controller('admin/feed-items')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminFeedItemsController {
  constructor(private readonly feedItemsAdmin: FeedItemsAdminService) {}

  @Get()
  list(@Query() query: ListAdminFeedItemsQueryDto) {
    return this.feedItemsAdmin.list(query);
  }

  @Post('reindex-embeddings')
  reindexEmbeddings(@Body() body: ReindexFeedEmbeddingsBodyDto) {
    return this.feedItemsAdmin.enqueueReindexFeedEmbeddings(body);
  }

  @Get(':id')
  getOne(@Param('id') id: string) {
    return this.feedItemsAdmin.getOne(id);
  }
}
