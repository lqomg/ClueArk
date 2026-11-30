import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import type { JwtValidatedUser } from '../strategies/jwt.strategy';

/** Block writes that evict user sessions or change device delivery channels */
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
