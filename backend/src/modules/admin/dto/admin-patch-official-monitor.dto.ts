import {
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { DescriptionI18nDto, TitleI18nDto } from './official-copy-i18n.dto';
import { PUBLIC_MONITOR_CATEGORIES, type PublicMonitorCategory } from '../../monitors/public-monitor-category';

export class AdminPatchOfficialMonitorDto {
  /** true=暂停；false=恢复 */
  @IsOptional()
  @IsBoolean()
  paused?: boolean;

  /** 官方目录展示顺序，越小越靠前 */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(999999)
  displayOrder?: number;

  @IsOptional()
  @IsIn(PUBLIC_MONITOR_CATEGORIES)
  publicCategory?: PublicMonitorCategory;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => TitleI18nDto)
  titleI18n?: TitleI18nDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => DescriptionI18nDto)
  descriptionI18n?: DescriptionI18nDto;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string;

  /** 封面公开 URL；空字符串可清空（回退无封面展示） */
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  coverImageUrl?: string;
}
