import { IsMongoId, IsOptional } from 'class-validator';

export class GetFeedItemQueryDto {
  @IsOptional()
  @IsMongoId()
  monitorId?: string;
}
