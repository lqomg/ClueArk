import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import type { JwtValidatedUser } from '../strategies/jwt.strategy';

/** 拦截会挤掉用户会话或改设备通道的写操作 */
@Injectable()
export class ForbidImpersonationGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{ user?: JwtValidatedUser }>();
    if (req.user?.impersonatedBy) {
      throw new ForbiddenException('impersonation_session_action_blocked');
    }
    return true;
  }
}
