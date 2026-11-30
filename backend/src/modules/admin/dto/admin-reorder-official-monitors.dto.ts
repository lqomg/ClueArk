import { ArrayMaxSize, ArrayMinSize, IsArray, IsMongoId } from 'class-validator';

export class AdminReorderOfficialMonitorsDto {
  /** Official monitor ids in display order (earlier = higher) */
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsMongoId({ each: true })
  orderedIds: string[];
}
