import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { CurrentUser } from '../auth/decorators';
import type { JwtValidatedUser } from '../auth/strategies/jwt.strategy';
import { FeedItemTranslationService } from './feed-item-translation.service';
import { FeedItemUserService } from './feed-item-user.service';
import { GetFeedItemQueryDto } from './dto/get-feed-item.query.dto';

/** On-demand user translation (materialized cache; do not call from ingest/embed paths). */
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
