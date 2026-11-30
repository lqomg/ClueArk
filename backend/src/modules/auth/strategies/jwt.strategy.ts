import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument } from '../../users/schemas/user.schema';
import { USER_ROLE, type UserRole } from '../../users/user-role';
import { touchUserLastSeen } from '../../users/user-last-seen';
import { IMPERSONATION_JWT_TYP, isSystemUserEmail } from '../impersonation.constants';

export interface JwtValidatedUser {
  userId: string;
  email?: string;
  role: UserRole;
  /** User preferred locale (auth already loaded users; read path may skip locale lookup) */
  locale?: string;
  /** Impersonation issuer; when set, no lastSeen update and no user JWT eviction */
  impersonatedBy?: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly configService: ConfigService,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get('JWT_SECRET'),
    });
  }

  async validate(payload: {
    sub: string;
    email?: string;
    iat?: number;
    typ?: string;
    impersonatedBy?: string;
  }): Promise<JwtValidatedUser> {
    const impersonatedBy =
      payload.typ === IMPERSONATION_JWT_TYP && typeof payload.impersonatedBy === 'string'
        ? payload.impersonatedBy.trim()
        : '';
    const isImpersonation = impersonatedBy.length > 0;

    const user = await this.userModel
      .findById(payload.sub)
      .select('email phone isActive role passwordChangedAt lastSeenAt locale')
      .lean()
      .exec();
    if (!user) {
      throw new UnauthorizedException('user_inactive_or_missing');
    }
    const allowInactiveSystem =
      isImpersonation &&
      isSystemUserEmail(user.email, this.configService.get<string>('SYSTEM_USER_EMAIL'));
    if (user.isActive === false && !allowInactiveSystem) {
      throw new UnauthorizedException('user_inactive_or_missing');
    }
    const role = (user.role as UserRole | undefined) ?? USER_ROLE.User;
    if (isImpersonation && role === USER_ROLE.Admin) {
      throw new UnauthorizedException('cannot_impersonate_admin');
    }
    // After password change, invalidate tokens issued before (1s grace)
    // Void impersonation token only; no passwordChangedAt write; user session stays
    const changedAt = (user as { passwordChangedAt?: Date }).passwordChangedAt;
    if (changedAt) {
      const issuedAtMs = (payload.iat ?? 0) * 1000;
      if (issuedAtMs + 1000 < new Date(changedAt).getTime()) {
        throw new UnauthorizedException('token_revoked_password_changed');
      }
    }

    if (!isImpersonation) {
      touchUserLastSeen(this.userModel, String(user._id), {
        lastSeenAt: (user as { lastSeenAt?: Date }).lastSeenAt,
      });
    }

    const localeRaw = typeof (user as { locale?: unknown }).locale === 'string'
      ? String((user as { locale?: string }).locale).trim()
      : '';
    return {
      userId: String(user._id),
      email: user.email || undefined,
      role,
      ...(localeRaw ? { locale: localeRaw } : {}),
      ...(isImpersonation ? { impersonatedBy } : {}),
    };
  }
}
