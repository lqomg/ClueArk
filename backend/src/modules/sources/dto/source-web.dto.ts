import { IsArray, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { SOURCE_WEB_MODES, type SourceWebMode } from '../source-web';

export class SourceWebDto {
  @IsString()
  @MinLength(8)
  @MaxLength(2048)
  url: string;

  @IsOptional()
  @IsString()
  @IsIn([...SOURCE_WEB_MODES])
  mode?: SourceWebMode;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  listItemSelector?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  linkSelector?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  titleSelector?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  summarySelector?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  publishedAtSelector?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  includePatterns?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  excludePatterns?: string[];
}

export class SourceWebPatchDto extends SourceWebDto {}
