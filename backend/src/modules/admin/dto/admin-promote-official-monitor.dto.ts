import { IsIn, IsMongoId, IsObject, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { DescriptionI18nDto, TitleI18nDto } from './official-copy-i18n.dto';
import {
  PUBLIC_MONITOR_CATEGORIES,
  type PublicMonitorCategory,
} from '../../monitors/public-monitor-category';

export class AdminPromoteOfficialMonitorDto {
  /** 全站已有监控 ID：提升为官方（属主迁到系统用户） */
  @IsMongoId()
  monitorId: string;

  /** 公开分类（必选；用户侧按 locale 展示文案） */
  @IsIn(PUBLIC_MONITOR_CATEGORIES)
  publicCategory: PublicMonitorCategory;

  /** 多语言标题（任一门即可，保存时后端自动补译其余；zh-CN 仍缺失才拒绝） */
  @IsObject()
  @ValidateNested()
  @Type(() => TitleI18nDto)
  titleI18n: TitleI18nDto;

  /** 多语言描述（任一门即可，保存时后端自动补译其余；zh-CN 仍缺失才拒绝） */
  @IsObject()
  @ValidateNested()
  @Type(() => DescriptionI18nDto)
  descriptionI18n: DescriptionI18nDto;
}
