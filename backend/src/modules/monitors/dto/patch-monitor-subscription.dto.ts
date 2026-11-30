import { IsBoolean, IsOptional } from 'class-validator';

/** PATCH /monitors/:id/subscription — muted 与 pushOnDevelopmentUpdate 至少一项 */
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
