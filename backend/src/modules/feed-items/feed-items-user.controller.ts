import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { CurrentUser } from '../auth/decorators';
import type { JwtValidatedUser } from '../auth/strategies/jwt.strategy';
import { FeedItemTranslationService } from './feed-item-translation.service';
import { FeedItemUserService } from './feed-item-user.service';
import { GetFeedItemQueryDto } from './dto/get-feed-item.query.dto';

/** 用户按需翻译条目（物化缓存，禁止 ingest/embed 路径调用） */
@Controller('feed-items')
@UseGuards(OptionalJwtAuthGuard)
export class FeedItemsUserController {
  constructor(
    private readonly translationService: FeedItemTranslationService,
    private readonly feedItemUser: FeedItemUserService,
  ) {}

  @Get(':id/translation')
  getTranslation(
    @CurrentUser() user: JwtValidatedUser | null,
    @Param('id') id: string,
    @Query('locale') locale?: string,
  ) {
    return this.translationService.getTranslation(id, locale, {
      allowLiveLlm: Boolean(user?.userId),
    });
  }

  @Get(':id')
  getOne(
    @CurrentUser() user: JwtValidatedUser | null,
    @Param('id') id: string,
    @Query() query: GetFeedItemQueryDto,
  ) {
    return this.feedItemUser.getDetail(user?.userId ?? null, id, query.monitorId);
  }
}
