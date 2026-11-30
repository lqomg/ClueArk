import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsOptional, IsString, MaxLength } from 'class-validator';
import { TOPIC_SCOPE_EXCLUDE_MAX, TOPIC_SCOPE_FOCUS_MAX, TOPIC_SCOPE_NOTES_MAX } from '../topic-scope.util';

export class PatchMonitorTopicScopeDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(TOPIC_SCOPE_FOCUS_MAX)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  focus?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(TOPIC_SCOPE_EXCLUDE_MAX)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  exclude?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(TOPIC_SCOPE_NOTES_MAX)
  @Type(() => String)
  notes?: string;
}
