import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export type HomeFeedTab = 'subscribed' | 'recommended';

/** 上限仍为约 90 天；默认改为 30 天（30 * 24） */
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

  /** subscribed = 自建+已订；recommended = 未订阅的官方进展（发现流） */
  @IsOptional()
  @IsIn(['subscribed', 'recommended'])
  tab?: HomeFeedTab = 'subscribed';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(HOME_FEED_PAGE_LIMIT_MAX)
  limit?: number = HOME_FEED_PAGE_LIMIT_DEFAULT;

  /** 上一页末条游标（opaque）；首屏不传 */
  @IsOptional()
  @IsString()
  @MaxLength(256)
  cursor?: string;
}
