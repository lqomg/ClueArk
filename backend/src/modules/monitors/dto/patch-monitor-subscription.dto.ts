import { IsBoolean, IsOptional } from 'class-validator';

/** PATCH /monitors/:id/subscription — at least one of muted or pushOnDevelopmentUpdate */
export class PatchMonitorSubscriptionDto {
  @IsOptional()
  @IsBoolean()
  muted?: boolean;

  @IsOptional()
  @IsBoolean()
  pushOnDevelopmentUpdate?: boolean;

  @IsOptional()
  @IsBoolean()
  emailOnDevelopmentUpdate?: boolean;
}
