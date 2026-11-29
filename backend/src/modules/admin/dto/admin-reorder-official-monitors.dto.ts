import { ArrayMaxSize, ArrayMinSize, IsArray, IsMongoId } from 'class-validator';

export class AdminReorderOfficialMonitorsDto {
  /** 按展示顺序排列的官方监控 ID（越前越靠前） */
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsMongoId({ each: true })
  orderedIds: string[];
}
