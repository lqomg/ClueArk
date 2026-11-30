import { IsBoolean } from 'class-validator';

/** PATCH /monitors/:id/email-preference — 自建：进展提醒是否发邮件（Pro） */
export class PatchMonitorEmailPreferenceDto {
  @IsBoolean()
  emailOnDevelopmentUpdate: boolean;
}
