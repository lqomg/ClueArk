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
  /** true=pause; false=resume */
  @IsOptional()
  @IsBoolean()
  paused?: boolean;

  /** Official catalog order; lower numbers first */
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

  /** Public cover URL; empty string clears (fallback no cover) */
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  coverImageUrl?: string;
}
