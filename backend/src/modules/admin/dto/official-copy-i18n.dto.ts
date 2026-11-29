import { IsObject, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

/** 官方监控多语言标题 */
export class TitleI18nDto {
  @IsOptional() @IsString() @MaxLength(200) en?: string;
  @IsOptional() @IsString() @MaxLength(200) 'zh-CN'?: string;
  @IsOptional() @IsString() @MaxLength(200) ja?: string;
  @IsOptional() @IsString() @MaxLength(200) ko?: string;
}

/** 官方监控多语言描述 */
export class DescriptionI18nDto {
  @IsOptional() @IsString() @MaxLength(4000) en?: string;
  @IsOptional() @IsString() @MaxLength(4000) 'zh-CN'?: string;
  @IsOptional() @IsString() @MaxLength(4000) ja?: string;
  @IsOptional() @IsString() @MaxLength(4000) ko?: string;
}

export class AdminOfficialCopyI18nBodyDto {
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
