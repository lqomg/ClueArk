import { IsObject, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { DescriptionI18nDto, TitleI18nDto } from './official-copy-i18n.dto';

/** Admin one-click translate official title/description (no persist) */
export class AdminPreviewOfficialI18nDto {
  @IsString()
  @MaxLength(200)
  title: string;

  @IsString()
  @MaxLength(4000)
  description: string;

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
}
