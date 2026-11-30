import {
  Body,
  Controller,
  Headers,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { CurrentUser } from './decorators';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import {
  DeleteAccountDto,
  ExchangeImpersonationDto,
  LoginDto,
  GoogleLoginDto,
  AppleLoginDto,
  BindEmailDto,
  LoginOtpDto,
  PhoneLoginDto,
  PhoneSendCodeDto,
  RegisterDto,
  ResetPasswordDto,
  SendRegisterCodeDto,
  SendResetCodeDto,
} from './dto';
import { ImpersonationService } from './impersonation.service';
import { ForbidImpersonationGuard } from './guards/forbid-impersonation.guard';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly impersonationService: ImpersonationService,
  ) {}

  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.authService.loginWithPassword(dto.account, dto.password);
  }

  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('google')
  loginWithGoogle(
    @Body() dto: GoogleLoginDto,
    @Headers('x-time-zone') clientTimeZone?: string,
  ) {
    return this.authService.loginWithGoogle(dto.idToken, clientTimeZone);
  }

  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('apple')
  loginWithApple(
    @Body() dto: AppleLoginDto,
    @Headers('x-time-zone') clientTimeZone?: string,
  ) {
    return this.authService.loginWithApple(dto, clientTimeZone);
  }

  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('login/send-code')
  sendLoginCode(@Body() dto: SendResetCodeDto) {
    return this.authService.sendLoginOtpCode(dto.email);
  }

  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('login/otp')
  loginOtp(@Body() dto: LoginOtpDto) {
    return this.authService.loginWithOtp(dto.email, dto.code);
  }

  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('phone/send-code')
  sendPhoneLoginCode(@Body() dto: PhoneSendCodeDto) {
    return this.authService.sendPhoneLoginCode(dto.phone);
  }

  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('phone/login')
  loginWithPhone(
    @Body() dto: PhoneLoginDto,
    @Headers('x-time-zone') clientTimeZone?: string,
  ) {
    return this.authService.loginWithPhone(dto.phone, dto.code, clientTimeZone);
  }

  @UseGuards(JwtAuthGuard, ForbidImpersonationGuard, ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('phone/bind/send-code')
  sendBindPhoneCode(@CurrentUser('userId') userId: string, @Body() dto: PhoneSendCodeDto) {
    return this.authService.sendBindPhoneCode(userId, dto.phone);
  }

  @UseGuards(JwtAuthGuard, ForbidImpersonationGuard, ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('phone/bind')
  bindPhone(@CurrentUser('userId') userId: string, @Body() dto: PhoneLoginDto) {
    return this.authService.bindPhone(userId, dto.phone, dto.code);
  }

  @UseGuards(JwtAuthGuard, ForbidImpersonationGuard, ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('email/bind/send-code')
  sendBindEmailCode(@CurrentUser('userId') userId: string, @Body() dto: SendRegisterCodeDto) {
    return this.authService.sendBindEmailCode(userId, dto.email);
  }

  @UseGuards(JwtAuthGuard, ForbidImpersonationGuard, ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('email/bind')
  bindEmail(@CurrentUser('userId') userId: string, @Body() dto: BindEmailDto) {
    return this.authService.bindEmail(userId, dto.email, dto.code);
  }

  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('register/send-code')
  sendRegisterCode(@Body() dto: SendRegisterCodeDto) {
    return this.authService.sendRegisterCode(dto.email);
  }

  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('register')
  register(
    @Body() dto: RegisterDto,
    @Headers('x-time-zone') clientTimeZone?: string,
  ) {
    return this.authService.register(dto, clientTimeZone);
  }

  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('password-reset/send-code')
  sendResetCode(@Body() dto: SendResetCodeDto) {
    return this.authService.sendPasswordResetCode(dto.email);
  }

  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('password-reset/confirm')
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPasswordWithCode(dto.email, dto.code, dto.newPassword);
  }

  /** Ops one-time exchange code → short-lived user JWT (no lastSeen / no evicting user session) */
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('impersonate/exchange')
  exchangeImpersonation(@Body() dto: ExchangeImpersonationDto) {
    return this.impersonationService.exchangeCode(dto.code);
  }

  /**
   * Account deletion API (Google Play compliance).
   * Users delete via marketing page with email and password.
   */
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @Post('delete-account')
  deleteAccount(@Body() dto: DeleteAccountDto) {
    return this.authService.deleteAccount(dto);
  }

  /**
   * In-app account deletion (App Store 5.1.1(v)).
   * Requires auth; deletes the current user and related data.
   */
  @UseGuards(JwtAuthGuard, ForbidImpersonationGuard, ThrottlerGuard)
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @Post('me/delete')
  deleteMyAccount(@CurrentUser('userId') userId: string) {
    return this.authService.deleteAccountByUserId(userId);
  }
}
