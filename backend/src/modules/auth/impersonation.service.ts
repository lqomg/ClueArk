import { ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { randomBytes } from 'crypto';
import { Model } from 'mongoose';
import { toPlainObject } from '../../common/utils';
import { LoggerService } from '../logger/logger.service';
import { USER_ROLE } from '../users/user-role';
import { UsersService } from '../users/users.service';
import type { UserDocument } from '../users/schemas/user.schema';
import { AuthService } from './auth.service';
import {
  IMPERSONATION_CODE_TTL_SEC,
  IMPERSONATION_JWT_TYP,
  IMPERSONATION_TOKEN_TTL,
  IMPERSONATION_TOKEN_TTL_SEC,
  isSystemUserEmail,
} from './impersonation.constants';
import { ImpersonationCode, ImpersonationCodeDocument } from './schemas/impersonation-code.schema';

export type ImpersonationIssueResult = {
  code: string;
  expiresInSec: number;
  tokenExpiresInSec: number;
  webUrl: string;
};

@Injectable()
export class ImpersonationService {
  private readonly logger: LoggerService;

  constructor(
    private readonly usersService: UsersService,
    private readonly authService: AuthService,
    private readonly config: ConfigService,
    @InjectModel(ImpersonationCode.name)
    private readonly codeModel: Model<ImpersonationCodeDocument>,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.createLogger(ImpersonationService.name);
  }

  async issueCode(adminUserId: string, targetUserId: string): Promise<ImpersonationIssueResult> {
    const target = await this.loadImpersonationTarget(targetUserId);
    const code = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + IMPERSONATION_CODE_TTL_SEC * 1000);
    await this.codeModel.create({
      code,
      targetUserId,
      adminUserId,
      expiresAt,
      consumed: false,
    });
    const plain = toPlainObject(target) as { email?: string };
    this.logger.log(
      `event=impersonation_issued adminId=${adminUserId} targetUserId=${targetUserId} email=${plain.email ?? ''}`,
    );
    return {
      code,
      expiresInSec: IMPERSONATION_CODE_TTL_SEC,
      tokenExpiresInSec: IMPERSONATION_TOKEN_TTL_SEC,
      webUrl: this.buildWebUrl(code),
    };
  }

  async exchangeCode(codeRaw: string) {
    const code = codeRaw.trim().toLowerCase();
    const now = new Date();
    const doc = await this.codeModel
      .findOneAndUpdate(
        { code, consumed: false, expiresAt: { $gt: now } },
        { $set: { consumed: true } },
        { new: true },
      )
      .exec();
    if (!doc) {
      throw new UnauthorizedException('impersonation_code_invalid');
    }
    const target = await this.loadImpersonationTarget(doc.targetUserId);
    this.logger.log(
      `event=impersonation_exchanged adminId=${doc.adminUserId} targetUserId=${doc.targetUserId}`,
    );
    const session = this.authService.issueTokenResponse(target, {
      touchLastSeen: false,
      expiresIn: IMPERSONATION_TOKEN_TTL,
      payloadExtra: {
        typ: IMPERSONATION_JWT_TYP,
        impersonatedBy: doc.adminUserId,
      },
    });
    return { ...session, impersonation: true as const };
  }

  private async loadImpersonationTarget(targetUserId: string): Promise<UserDocument> {
    const target = await this.usersService.findById(targetUserId);
    if (!target) {
      throw new NotFoundException('user_not_found');
    }
    const plain = toPlainObject(target) as { role?: string; isActive?: boolean; email?: string };
    if (plain.role === USER_ROLE.Admin) {
      throw new ForbiddenException('cannot_impersonate_admin');
    }
    const systemEmail = this.config.get<string>('SYSTEM_USER_EMAIL');
    if (plain.isActive === false && !isSystemUserEmail(plain.email, systemEmail)) {
      throw new ForbiddenException('cannot_impersonate_inactive');
    }
    return target;
  }

  private buildWebUrl(code: string): string {
    const base = (this.config.get<string>('WEB_BASE_URL') || 'https://clueark.com')
      .trim()
      .replace(/\/+$/, '');
    return `${base}/impersonate#${code}`;
  }
}
