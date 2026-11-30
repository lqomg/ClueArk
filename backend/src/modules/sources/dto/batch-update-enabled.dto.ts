import { ArrayMinSize, IsArray, IsBoolean, IsMongoId } from 'class-validator';

export class BatchUpdateSourcesEnabledDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsMongoId({ each: true })
  ids: string[];

  @IsBoolean()
  enabled: boolean;
}
