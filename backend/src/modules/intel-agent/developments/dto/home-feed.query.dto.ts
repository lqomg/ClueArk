import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export type HomeFeedTab = 'subscribed' | 'recommended';

/** Cap remains ~90 days; default changed to 30 days (30 * 24) */
export const HOME_FEED_RECENT_HOURS_MAX = 2160;
export const HOME_FEED_RECENT_HOURS_DEFAULT = 720;
export const HOME_FEED_PAGE_LIMIT_DEFAULT = 20;
export const HOME_FEED_PAGE_LIMIT_MAX = 50;

export class HomeFeedQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(HOME_FEED_RECENT_HOURS_MAX)
  recentHours?: number = HOME_FEED_RECENT_HOURS_DEFAULT;

  /** subscribed = self-built + subscribed; recommended = unsubscribed official developments (discovery stream) */
  @IsOptional()
  @IsIn(['subscribed', 'recommended'])
  tab?: HomeFeedTab = 'subscribed';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(HOME_FEED_PAGE_LIMIT_MAX)
  limit?: number = HOME_FEED_PAGE_LIMIT_DEFAULT;

  /** Opaque cursor of the last item on the previous page; omit on first screen */
  @IsOptional()
  @IsString()
  @MaxLength(256)
  cursor?: string;
}
