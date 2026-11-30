import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, UpdateQuery } from 'mongoose';
import { randomInt } from 'crypto';
import { OAuth2Client } from 'google-auth-library';
import * as jose from 'jose';
import { UsersService } from '../users/users.service';
import { LoggerService } from '../logger/logger.service';
import { MailService, type OtpMailScene } from '../mail/mail.service';
import { toPlainObject } from '../../common/utils';
import type { UserDocument } from '../users/schemas/user.schema';
import { USER_ROLE } from '../users/user-role';
import { PasswordResetCode, PasswordResetCodeDocument } from './schemas/password-reset-code.schema';
import { RegisterEmailCode, RegisterEmailCodeDocument } from './schemas/register-email-code.schema';
import { LoginOtpCode, LoginOtpCodeDocument } from './schemas/login-otp-code.schema';
import type { RegisterDto } from './dto/register.dto';
import type { DeleteAccountDto } from './dto/delete-account.dto';
import type { AppleLoginDto } from './dto/apple-login.dto';
import { I18nContext } from 'nestjs-i18n';
import { normalizeLocale } from '../../common/utils/locale.utils';
import { isDuplicateKeyError, maskCnMobile, normalizeCnMobile } from '../../common/utils/phone.utils';
import { PhoneSmsVerifyService } from './phone-sms-verify.service';

const OTP_TTL_MS = 15 * 60_000;
const OTP_RESEND_MS = 60_000;
/** Max cumulative verification failures per email; voids all active codes when reached */
const MAX_OTP_ATTEMPTS = 5;

const APPLE_ISSUER = 'https://appleid.apple.com';
const APPLE_JWKS = jose.createRemoteJWKSet(new URL(`${APPLE_ISSUER}/auth/keys`));

/** Shared fields on one-time code documents for atomic consume logic */
interface OtpCodeFields {
  email: string;
  code: string;
  expiresAt: Date;
  consumed: boolean;
  attempts: number;
}

@Injectable()
export class AuthService {
  private readonly logger: LoggerService;
  private googleClient: OAuth2Client | null = null;

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly mailService: MailService,
    private readonly config: ConfigService,
    @InjectModel(PasswordResetCode.name) private readonly resetCodeModel: Model<PasswordResetCodeDocument>,
    @InjectModel(RegisterEmailCode.name) private readonly registerCodeModel: Model<RegisterEmailCodeDocument>,
    @InjectModel(LoginOtpCode.name) private readonly loginOtpCodeModel: Model<LoginOtpCodeDocument>,
    private readonly phoneSms: PhoneSmsVerifyService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(AuthService.name);
  }

  private makeSixDigitCode(): string {
    return String(randomInt(0, 1_000_000)).padStart(6, '0');
  }

  /**
   * Atomically validate and consume a one-time verification code (prevents concurrent reuse).
   * On failure, increment attempts for all active codes for that email; void all when the cap is reached to block brute force.
   * @returns true when matched and consumed; otherwise false.
   */
  private async consumeOtpCode<T extends OtpCodeFields>(
    model: Model<T>,
    email: string,
    code: string,
  ): Promise<boolean> {
    const now = new Date();
    const consumed = await model
      .findOneAndUpdate(
        {
          email,
          code: code.trim(),
          consumed: false,
          expiresAt: { $gt: now },
          attempts: { $lt: MAX_OTP_ATTEMPTS },
        } as FilterQuery<T>,
        { $set: { consumed: true } } as UpdateQuery<T>,
        { sort: { createdAt: -1 }, new: true },
      )
      .exec();
    if (consumed) {
      return true;
    }
    await model
      .updateMany(
        { email, consumed: false, expiresAt: { $gt: now } } as FilterQuery<T>,
        { $inc: { attempts: 1 } } as UpdateQuery<T>,
      )
      .exec();
    await model
      .updateMany(
        { email, consumed: false, attempts: { $gte: MAX_OTP_ATTEMPTS } } as FilterQuery<T>,
        { $set: { consumed: true } } as UpdateQuery<T>,
      )
      .exec();
    return false;
  }

  private resolveRequestLang(): string {
    return normalizeLocale(I18nContext.current()?.lang);
  }

  private async deliverOtpEmail(to: string, code: string, scene: OtpMailScene): Promise<void> {
    const lang = this.resolveRequestLang();
    if (!this.mailService.isConfigured()) {
      this.logger.warn(
        `[mail disabled] scene=${scene} email=${to} lang=${lang} code=${code}（15 分钟内有效，未实际发信）`,
      );
      return;
    }
    try {
      await this.mailService.sendOtpEmail({ to, code, scene, lang });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.error(`mail_send_failed scene=${scene} to=${to} err=${msg}`);
      throw new ServiceUnavailableException('mail_send_failed');
    }
  }

  async validateUser(account: string, password: string): Promise<UserDocument | null> {
    const trimmed = account.trim();
    if (!trimmed) return null;
    // Email-only login (username not unique; must not be used as credential)
    const user = await this.usersService.findByEmail(trimmed);
    if (!user) {
      return null;
    }
    const plain = toPlainObject(user);
    if (!plain.password) {
      return null;
    }
    const ok = await this.usersService.validatePassword(password, plain.password as string);
    if (!ok) {
      return null;
    }
    return user;
  }

  login(user: UserDocument) {
    return this.issueTokenResponse(user, { touchLastSeen: true });
  }

  /**
   * Issue user session JWT. Impersonation requires touchLastSeen=false and must not set passwordChangedAt.
   */
  issueTokenResponse(
    user: UserDocument,
    opts?: {
      touchLastSeen?: boolean;
      expiresIn?: string;
      payloadExtra?: Record<string, string>;
    },
  ) {
    const userObject = toPlainObject(user as UserDocument) as unknown as Record<string, unknown>;
    const userId = String(userObject._id);
    const email = typeof userObject.email === 'string' ? userObject.email : '';
    const phone = typeof userObject.phone === 'string' ? userObject.phone : '';
    if (opts?.touchLastSeen !== false) {
      this.logger.log(`User login: ${email || (phone ? maskCnMobile(phone) : userId)}`);
      this.usersService.touchLastSeen(userId, { force: true });
    }
    const role = (userObject.role as string) || USER_ROLE.User;
    const payload = {
      ...(email ? { email } : {}),
      sub: userId,
      role,
      ...(opts?.payloadExtra ?? {}),
    };
    const timeZone =
      typeof userObject.timeZone === 'string' && userObject.timeZone.trim()
        ? userObject.timeZone.trim()
        : 'Asia/Shanghai';
    const locale = normalizeLocale(
      typeof userObject.locale === 'string' ? userObject.locale : undefined,
    );
    return {
      access_token: this.jwtService.sign(payload, opts?.expiresIn ? { expiresIn: opts.expiresIn } : undefined),
      user: {
        _id: userId,
        id: userId,
        email: email || undefined,
        phone: phone || undefined,
        username: userObject.username,
        role,
        timeZone,
        locale,
        isActive: userObject.isActive,
        createdAt: userObject.createdAt,
        updatedAt: userObject.updatedAt,
      },
    };
  }

  /** Email + password, single-step JWT */
  /** Google idToken login: verify, then find or create user by googleSub / email */
  async loginWithGoogle(idToken: string, clientTimeZone?: string) {
    const payload = await this.verifyGoogleIdToken(idToken);
    const email = payload.email?.trim().toLowerCase();
    const googleSub = payload.sub?.trim();
    if (!email || !googleSub) {
      throw new UnauthorizedException('invalid_google_token');
    }
    if (payload.email_verified !== true) {
      throw new UnauthorizedException('google_email_unverified');
    }

    let user = await this.usersService.findByGoogleSub(googleSub);
    if (!user) {
      const byEmail = await this.usersService.findByEmail(email);
      if (byEmail) {
        if (byEmail.isActive === false) {
          throw new UnauthorizedException('invalid_credentials');
        }
        const plain = toPlainObject(byEmail) as { googleSub?: string };
        if (plain.googleSub && plain.googleSub !== googleSub) {
          throw new ConflictException('google_account_conflict');
        }
        user = plain.googleSub
          ? byEmail
          : await this.usersService.bindGoogleSub(String(byEmail._id), googleSub);
      } else {
        const lang = I18nContext.current()?.lang;
        user = await this.usersService.createFromGoogle({
          email,
          googleSub,
          locale: normalizeLocale(lang),
          timeZone: clientTimeZone,
        });
      }
    }

    if (user.isActive === false) {
      throw new UnauthorizedException('invalid_credentials');
    }
    this.logger.log(`Google login: ${email}`);
    return this.login(user);
  }

  private getGoogleOAuthClient(): OAuth2Client {
    if (this.googleClient) return this.googleClient;
    const clientId = this.config.get<string>('GOOGLE_CLIENT_ID')?.trim();
    if (!clientId) {
      throw new ServiceUnavailableException('google_not_configured');
    }
    this.googleClient = new OAuth2Client(clientId);
    return this.googleClient;
  }

  private async verifyGoogleIdToken(idToken: string): Promise<{
    sub?: string;
    email?: string;
    email_verified?: boolean;
  }> {
    const token = idToken.trim();
    if (!token) {
      throw new UnauthorizedException('invalid_google_token');
    }
    try {
      const client = this.getGoogleOAuthClient();
      const clientId = this.config.get<string>('GOOGLE_CLIENT_ID')!.trim();
      const ticket = await client.verifyIdToken({
        idToken: token,
        audience: clientId,
      });
      const payload = ticket.getPayload();
      if (!payload) {
        throw new UnauthorizedException('invalid_google_token');
      }
      return payload;
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new UnauthorizedException('invalid_google_token');
    }
  }

  /**
   * Apple identityToken login: lookup by appleSub; new users need email (from token or first-authorization client fallback).
   */
  async loginWithApple(dto: AppleLoginDto, clientTimeZone?: string) {
    const payload = await this.verifyAppleIdentityToken(dto.identityToken);
    const appleSub = payload.sub?.trim();
    if (!appleSub) {
      throw new UnauthorizedException('invalid_apple_token');
    }

    let user = await this.usersService.findByAppleSub(appleSub);
    if (!user) {
      const emailFromToken = payload.email?.trim().toLowerCase();
      const emailFromClient = dto.email?.trim().toLowerCase();
      const email = emailFromToken || emailFromClient;
      if (!email) {
        throw new UnauthorizedException('apple_email_required');
      }
      if (emailFromToken && payload.email_verified === false) {
        throw new UnauthorizedException('apple_email_unverified');
      }

      const byEmail = await this.usersService.findByEmail(email);
      if (byEmail) {
        if (byEmail.isActive === false) {
          throw new UnauthorizedException('invalid_credentials');
        }
        const plain = toPlainObject(byEmail) as { appleSub?: string };
        if (plain.appleSub && plain.appleSub !== appleSub) {
          throw new ConflictException('apple_account_conflict');
        }
        user = plain.appleSub
          ? byEmail
          : await this.usersService.bindAppleSub(String(byEmail._id), appleSub);
      } else {
        const lang = I18nContext.current()?.lang;
        user = await this.usersService.createFromApple({
          email,
          appleSub,
          locale: normalizeLocale(lang),
          timeZone: clientTimeZone,
        });
      }
    }

    if (user.isActive === false) {
      throw new UnauthorizedException('invalid_credentials');
    }
    this.logger.log(`Apple login: userId=${String(user._id)}`);
    return this.login(user);
  }

  private getAppleAudience(): string {
    const bundleId =
      this.config.get<string>('APPLE_BUNDLE_ID')?.trim() ||
      this.config.get<string>('APNS_BUNDLE_ID')?.trim();
    if (bundleId) return bundleId;
    throw new ServiceUnavailableException('apple_not_configured');
  }

  private async verifyAppleIdentityToken(identityToken: string): Promise<{
    sub?: string;
    email?: string;
    email_verified?: boolean;
  }> {
    const token = identityToken.trim();
    if (!token) {
      throw new UnauthorizedException('invalid_apple_token');
    }
    try {
      const audience = this.getAppleAudience();
      const { payload } = await jose.jwtVerify(token, APPLE_JWKS, {
        issuer: APPLE_ISSUER,
        audience,
      });
      const emailVerifiedRaw = payload.email_verified;
      const email_verified =
        emailVerifiedRaw === true ||
        emailVerifiedRaw === 'true' ||
        emailVerifiedRaw === undefined;
      return {
        sub: typeof payload.sub === 'string' ? payload.sub : undefined,
        email: typeof payload.email === 'string' ? payload.email : undefined,
        email_verified,
      };
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new UnauthorizedException('invalid_apple_token');
    }
  }

  async loginWithPassword(account: string, password: string) {
    const normalized = account.trim().toLowerCase();
    const user = await this.usersService.findByEmail(normalized);
    if (!user) {
      throw new BadRequestException('email_not_registered');
    }
    if (user.isActive === false) {
      throw new UnauthorizedException('invalid_credentials');
    }
    const plain = toPlainObject(user);
    if (!plain.password) {
      throw new UnauthorizedException('invalid_credentials');
    }
    const ok = await this.usersService.validatePassword(password, plain.password as string);
    if (!ok) {
      throw new UnauthorizedException('invalid_credentials');
    }
    return this.login(user);
  }

  /** Send OTP for passwordless login to a registered email */
  async sendLoginOtpCode(email: string): Promise<{ ok: true }> {
    const normalized = email.trim().toLowerCase();
    const user = await this.usersService.findByEmail(normalized);
    if (!user) {
      throw new BadRequestException('email_not_registered');
    }
    const recent = await this.loginOtpCodeModel.findOne({ email: normalized }).sort({ createdAt: -1 }).lean().exec();
    const recentCreated = recent && 'createdAt' in recent ? (recent as { createdAt?: Date }).createdAt : undefined;
    if (recentCreated) {
      const delta = Date.now() - new Date(recentCreated).getTime();
      if (delta < OTP_RESEND_MS) {
        throw new HttpException('login_otp_rate_limited', HttpStatus.TOO_MANY_REQUESTS);
      }
    }
    const code = this.makeSixDigitCode();
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);
    const doc = await this.loginOtpCodeModel.create({
      email: normalized,
      code,
      expiresAt,
      consumed: false,
    });
    try {
      await this.deliverOtpEmail(normalized, code, 'login_otp');
    } catch (e) {
      await doc.deleteOne().exec();
      throw e;
    }
    return { ok: true };
  }

  /** Email + 6-digit OTP login (no password) */
  async loginWithOtp(email: string, code: string) {
    const normalized = email.trim().toLowerCase();
    const ok = await this.consumeOtpCode(this.loginOtpCodeModel, normalized, code);
    if (!ok) {
      throw new UnauthorizedException('invalid_credentials');
    }
    const user = await this.usersService.findByEmail(normalized);
    if (!user || user.isActive === false) {
      throw new UnauthorizedException('invalid_credentials');
    }
    return this.login(user);
  }

  async sendRegisterCode(email: string): Promise<{ ok: true }> {
    const normalized = email.trim().toLowerCase();
    // Email registered: return 409 so UI says already registered; do not send code.
    const exists = await this.usersService.findByEmail(normalized);
    if (exists) {
      throw new ConflictException('email_already_exists');
    }
    const recent = await this.registerCodeModel.findOne({ email: normalized }).sort({ createdAt: -1 }).lean().exec();
    const recentCreated = recent && 'createdAt' in recent ? (recent as { createdAt?: Date }).createdAt : undefined;
    if (recentCreated) {
      const delta = Date.now() - new Date(recentCreated).getTime();
      if (delta < OTP_RESEND_MS) {
        throw new HttpException('register_code_rate_limited', HttpStatus.TOO_MANY_REQUESTS);
      }
    }
    const code = this.makeSixDigitCode();
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);
    const doc = await this.registerCodeModel.create({
      email: normalized,
      code,
      expiresAt,
      consumed: false,
    });
    try {
      await this.deliverOtpEmail(normalized, code, 'register');
    } catch (e) {
      await doc.deleteOne().exec();
      throw e;
    }
    return { ok: true };
  }

  async register(dto: RegisterDto, clientTimeZone?: string) {
    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException('password_mismatch');
    }
    const normalized = dto.email.trim().toLowerCase();
    // Validate OTP first: same error for wrong code whether registered or not (anti-enumeration).
    // Registered emails do not receive codes here—must fail; create() is final existence check.
    const regOk = await this.consumeOtpCode(this.registerCodeModel, normalized, dto.code);
    if (!regOk) {
      throw new BadRequestException('invalid_or_expired_code');
    }

    const lang = I18nContext.current()?.lang;
    const user = await this.usersService.create({
      email: dto.email,
      password: dto.password,
      locale: normalizeLocale(lang),
      timeZone: clientTimeZone,
    });
    return this.login(user);
  }

  async sendPasswordResetCode(email: string): Promise<{ ok: true }> {
    const normalized = email.trim().toLowerCase();
    const user = await this.usersService.findByEmail(normalized);
    if (!user) {
      return { ok: true };
    }
    // Admins blocked from self-reset: same shape as unknown email; no mail.
    const role = String((toPlainObject(user) as { role?: string }).role ?? '');
    if (role === USER_ROLE.Admin) {
      this.logger.warn(`password_reset_blocked_admin email=${normalized}`);
      return { ok: true };
    }
    const recent = await this.resetCodeModel.findOne({ email: normalized }).sort({ createdAt: -1 }).lean().exec();
    const recentCreated = recent && 'createdAt' in recent ? (recent as { createdAt?: Date }).createdAt : undefined;
    if (recentCreated) {
      const delta = Date.now() - new Date(recentCreated).getTime();
      if (delta < OTP_RESEND_MS) {
        throw new HttpException('reset_code_rate_limited', HttpStatus.TOO_MANY_REQUESTS);
      }
    }
    const code = this.makeSixDigitCode();
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);
    const doc = await this.resetCodeModel.create({
      email: normalized,
      code,
      expiresAt,
      consumed: false,
    });
    try {
      await this.deliverOtpEmail(normalized, code, 'password_reset');
    } catch (e) {
      await doc.deleteOne().exec();
      throw e;
    }
    return { ok: true };
  }

  async resetPasswordWithCode(email: string, code: string, newPassword: string): Promise<{ ok: true }> {
    const normalized = email.trim().toLowerCase();
    const user = await this.usersService.findByEmail(normalized);
    const role = user
      ? String((toPlainObject(user) as { role?: string }).role ?? '')
      : '';
    if (role === USER_ROLE.Admin) {
      this.logger.warn(`password_reset_confirm_blocked_admin email=${normalized}`);
      throw new BadRequestException('invalid_or_expired_code');
    }
    const ok = await this.consumeOtpCode(this.resetCodeModel, normalized, code);
    if (!ok) {
      throw new BadRequestException('invalid_or_expired_code');
    }
    await this.usersService.setPasswordByEmail(normalized, newPassword);
    return { ok: true };
  }

  /**
   * Account deletion: after email + password verification, delete user and related data (monitors, notifications, snapshots, etc.).
   * Google Play compliance; no auth required via marketing page.
   */
  async deleteAccount(dto: DeleteAccountDto): Promise<{ ok: true }> {
    const normalized = dto.email.trim().toLowerCase();
    const user = await this.usersService.findByEmail(normalized);
    if (!user) {
      throw new BadRequestException('email_not_registered');
    }
    const plain = toPlainObject(user);
    if (!plain.password) {
      throw new UnauthorizedException('password_not_set');
    }
    const ok = await this.usersService.validatePassword(dto.password, plain.password as string);
    if (!ok) {
      throw new UnauthorizedException('invalid_credentials');
    }
    const role = (plain.role as string) || USER_ROLE.User;
    if (role === USER_ROLE.Admin) {
      throw new ForbiddenException('admin_account_cannot_be_deleted');
    }
    const userId = String((plain as unknown as Record<string, unknown>)._id);
    await this.usersService.deleteUserAndRelatedData(userId);
    this.logger.log(`Account deleted: ${normalized} (userId=${userId})`);
    return { ok: true };
  }

  /**
   * Authenticated account deletion (App Store / in-app delete).
   * No password required; supports OAuth-only users without a password.
   */
  async deleteAccountByUserId(userId: string): Promise<{ ok: true }> {
    const user = await this.usersService.findByIdForAuth(userId);
    if (!user) {
      throw new BadRequestException('user_not_found');
    }
    const role = user.role || USER_ROLE.User;
    if (role === USER_ROLE.Admin) {
      throw new ForbiddenException('admin_account_cannot_be_deleted');
    }
    await this.usersService.deleteUserAndRelatedData(userId);
    this.logger.log(
      `Account deleted (authenticated): ${user.email || (user.phone ? maskCnMobile(user.phone) : userId)} (userId=${userId})`,
    );
    return { ok: true };
  }

  private requireCnMobile(input: string): string {
    const phone = normalizeCnMobile(input);
    if (!phone) {
      throw new BadRequestException('invalid_phone_number');
    }
    return phone;
  }

  async sendPhoneLoginCode(phoneRaw: string): Promise<{ ok: true }> {
    const phone = this.requireCnMobile(phoneRaw);
    await this.phoneSms.sendVerifyCode(phone);
    return { ok: true };
  }

  async loginWithPhone(phoneRaw: string, code: string, clientTimeZone?: string) {
    const phone = this.requireCnMobile(phoneRaw);
    const ok = await this.phoneSms.checkVerifyCode(phone, code);
    if (!ok) {
      throw new UnauthorizedException('invalid_or_expired_code');
    }
    let user = await this.usersService.findByPhone(phone);
    if (!user) {
      const lang = I18nContext.current()?.lang;
      try {
        user = await this.usersService.createFromPhone({
          phone,
          locale: normalizeLocale(lang),
          timeZone: clientTimeZone,
        });
      } catch (e) {
        if (!(e instanceof ConflictException) && !isDuplicateKeyError(e)) throw e;
        user = await this.usersService.findByPhone(phone);
      }
    }
    if (!user || user.isActive === false) {
      throw new UnauthorizedException('invalid_credentials');
    }
    return this.login(user);
  }

  async sendBindPhoneCode(userId: string, phoneRaw: string): Promise<{ ok: true }> {
    const phone = this.requireCnMobile(phoneRaw);
    const me = await this.usersService.findById(userId);
    if (!me) {
      throw new BadRequestException('user_not_found');
    }
    if (me.phone === phone) {
      return { ok: true };
    }
    const taken = await this.usersService.findByPhone(phone);
    if (taken && String(taken._id) !== userId) {
      throw new ConflictException('phone_already_exists');
    }
    await this.phoneSms.sendVerifyCode(phone);
    return { ok: true };
  }

  async bindPhone(userId: string, phoneRaw: string, code: string) {
    const phone = this.requireCnMobile(phoneRaw);
    const me = await this.usersService.findById(userId);
    if (!me) {
      throw new BadRequestException('user_not_found');
    }
    if (me.phone !== phone) {
      const ok = await this.phoneSms.checkVerifyCode(phone, code);
      if (!ok) {
        throw new UnauthorizedException('invalid_or_expired_code');
      }
    }
    const user = await this.usersService.bindPhone(userId, phone);
    return this.issueTokenResponse(user, { touchLastSeen: false });
  }

  async sendBindEmailCode(userId: string, emailRaw: string): Promise<{ ok: true }> {
    const email = emailRaw.trim().toLowerCase();
    const me = await this.usersService.findById(userId);
    if (!me) {
      throw new BadRequestException('user_not_found');
    }
    if (me.email === email) {
      return { ok: true };
    }
    const taken = await this.usersService.findByEmail(email);
    if (taken && String(taken._id) !== userId) {
      throw new ConflictException('email_already_exists');
    }
    return this.sendRegisterCode(email);
  }

  async bindEmail(userId: string, emailRaw: string, code: string) {
    const email = emailRaw.trim().toLowerCase();
    const me = await this.usersService.findById(userId);
    if (!me) {
      throw new BadRequestException('user_not_found');
    }
    if (me.email !== email) {
      const ok = await this.consumeOtpCode(this.registerCodeModel, email, code);
      if (!ok) {
        throw new BadRequestException('invalid_or_expired_code');
      }
    }
    const user = await this.usersService.bindEmail(userId, email);
    return this.issueTokenResponse(user, { touchLastSeen: false });
  }
}
