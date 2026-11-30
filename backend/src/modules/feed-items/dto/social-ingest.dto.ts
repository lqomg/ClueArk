import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsISO8601,
  IsMongoId,
  IsOptional,
  IsString,
  IsUUID,
  IsBoolean,
  IsIn,
  MaxLength,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { SOCIAL_POST_TYPES, type SocialPostType } from '../feed-social-classification.util';

export class SocialIngestItemSocialDto {
  @IsOptional()
  @IsString()
  @MaxLength(32)
  platform?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  postId?: string;

  @IsOptional()
  @IsString()
  @IsIn([...SOCIAL_POST_TYPES])
  postType?: SocialPostType;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  authorScreenName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  referencedAuthorScreenName?: string;

  @IsOptional()
  @IsBoolean()
  hasMedia?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  expandedUrls?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(50000)
  authoredText?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50000)
  quotedText?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(4)
  @ValidateNested({ each: true })
  @Type(() => SocialIngestItemLinkPreviewDto)
  linkPreviews?: SocialIngestItemLinkPreviewDto[];
}

export class SocialIngestItemLinkPreviewDto {
  @IsOptional() @IsString() @MaxLength(2048) url?: string;
  @IsOptional() @IsString() @MaxLength(500) title?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsString() @MaxLength(200) providerName?: string;
}

export class SocialIngestItemDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2048)
  link!: string;

  /** Allow empty string: media-only posts skipped in service; one bad row must not 400 the whole batch. */
  @IsString()
  @MaxLength(500)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(50000)
  summary?: string;

  @IsOptional()
  @ValidateIf((_, v) => v != null)
  @IsString()
  @IsISO8601()
  publishedAt?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  guid?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(4)
  @IsString({ each: true })
  @MaxLength(2048, { each: true })
  mediaUrls?: string[];

  @IsOptional()
  @ValidateNested()
  @Type(() => SocialIngestItemSocialDto)
  social?: SocialIngestItemSocialDto;
}

export class SocialIngestBodyDto {
  @IsMongoId()
  sourceId!: string;

  @IsUUID()
  fetchRunId!: string;

  @IsISO8601()
  fetchedAt!: string;

  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => SocialIngestItemDto)
  items!: SocialIngestItemDto[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  errors?: string[];
}
