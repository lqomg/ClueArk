import { IsIn, IsMongoId, IsObject, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { DescriptionI18nDto, TitleI18nDto } from './official-copy-i18n.dto';
import {
  PUBLIC_MONITOR_CATEGORIES,
  type PublicMonitorCategory,
} from '../../monitors/public-monitor-category';

export class AdminPromoteOfficialMonitorDto {
  /** Existing monitor id: promote to official (owner → system user) */
  @IsMongoId()
  monitorId: string;

  /** Public category (required; user-facing copy per locale) */
  @IsIn(PUBLIC_MONITOR_CATEGORIES)
  publicCategory: PublicMonitorCategory;

  /** Localized titles (any one locale); backend fills rest on save; reject only if zh-CN still missing */
  @IsObject()
  @ValidateNested()
  @Type(() => TitleI18nDto)
  titleI18n: TitleI18nDto;

  /** Localized descriptions (any one locale); same auto-fill rules */
  @IsObject()
  @ValidateNested()
  @Type(() => DescriptionI18nDto)
  descriptionI18n: DescriptionI18nDto;
}
