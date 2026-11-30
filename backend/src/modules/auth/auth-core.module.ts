import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthService } from './auth.service';
import { UsersModule } from '../users/users.module';
import { PasswordResetCode, PasswordResetCodeSchema } from './schemas/password-reset-code.schema';
import { RegisterEmailCode, RegisterEmailCodeSchema } from './schemas/register-email-code.schema';
import { LoginOtpCode, LoginOtpCodeSchema } from './schemas/login-otp-code.schema';
import { ImpersonationCode, ImpersonationCodeSchema } from './schemas/impersonation-code.schema';
import { MailModule } from '../mail/mail.module';
import { AuthGuardsModule } from './auth-guards.module';
import { ImpersonationService } from './impersonation.service';
import { PhoneSmsVerifyService } from './phone-sms-verify.service';

/**
 * Auth core: AuthService + JWT guards. No HTTP controller; shared by API / worker.
 * Rate limit and /auth routes live in AuthModule (AppModule only).
 */
@Module({
  imports: [
    AuthGuardsModule,
    MailModule,
    UsersModule,
    MongooseModule.forFeature([
      { name: PasswordResetCode.name, schema: PasswordResetCodeSchema },
      { name: RegisterEmailCode.name, schema: RegisterEmailCodeSchema },
      { name: LoginOtpCode.name, schema: LoginOtpCodeSchema },
      { name: ImpersonationCode.name, schema: ImpersonationCodeSchema },
    ]),
  ],
  providers: [AuthService, ImpersonationService, PhoneSmsVerifyService],
  exports: [AuthService, ImpersonationService, PhoneSmsVerifyService, AuthGuardsModule],
})
export class AuthCoreModule {}
