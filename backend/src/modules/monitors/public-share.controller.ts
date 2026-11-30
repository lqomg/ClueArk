import {
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { SkipTransform } from '../../common/decorators/skip-transform.decorator';
import { MonitorsService } from './monitors.service';
import {
  buildShareCardHtml,
  buildShareNotFoundHtml,
} from './monitor-share-card.util';

@Controller('public/share')
export class PublicShareController {
  constructor(private readonly monitors: MonitorsService) {}

  @Get('topics/:id/meta')
  getTopicMeta(@Param('id') id: string, @Query('lang') lang?: string) {
    return this.monitors.getShareCardMeta(id, lang);
  }

  @Get('topics/:id')
  @SkipTransform()
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'public, max-age=300')
  async getTopicHtml(
    @Param('id') id: string,
    @Query('lang') lang: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    try {
      const meta = await this.monitors.getShareCardMeta(id, lang);
      return buildShareCardHtml({
        meta,
        webBaseUrl: this.monitors.getShareWebBaseUrl(),
        lang,
      });
    } catch (e) {
      if (e instanceof NotFoundException) {
        res.status(404);
        return buildShareNotFoundHtml(this.monitors.getShareWebBaseUrl(), lang);
      }
      throw e;
    }
  }

  @Get('developments/:id/meta')
  getDevelopmentMeta(@Param('id') id: string, @Query('lang') lang?: string) {
    return this.monitors.getDevelopmentShareCardMeta(id, lang);
  }

  @Get('developments/:id')
  @SkipTransform()
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'public, max-age=300')
  async getDevelopmentHtml(
    @Param('id') id: string,
    @Query('lang') lang: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    try {
      const meta = await this.monitors.getDevelopmentShareCardMeta(id, lang);
      return buildShareCardHtml({
        meta,
        webBaseUrl: this.monitors.getShareWebBaseUrl(),
        lang,
      });
    } catch (e) {
      if (e instanceof NotFoundException) {
        res.status(404);
        return buildShareNotFoundHtml(this.monitors.getShareWebBaseUrl(), lang);
      }
      throw e;
    }
  }
}
