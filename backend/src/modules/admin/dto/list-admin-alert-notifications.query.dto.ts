import { Type } from 'class-transformer';
import { IsIn, IsInt, IsMongoId, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class ListAdminAlertNotificationsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(168)
  hours?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;

  /** 标题 / 正文 / 监控标题关键词 */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;

  @IsOptional()
  @IsMongoId()
  monitorId?: string;

  @IsOptional()
  @IsMongoId()
  userId?: string;

  /** read | unread；缺省不限 */
  @IsOptional()
  @IsIn(['read', 'unread'])
  read?: 'read' | 'unread';
}
