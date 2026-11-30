import { IsBoolean } from 'class-validator';

/** PATCH /monitors/:id/email-preference — owned monitor: email on development alerts (Pro) */
export class PatchMonitorEmailPreferenceDto {
  @IsBoolean()
  emailOnDevelopmentUpdate: boolean;
}
