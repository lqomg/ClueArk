import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { LoggerService } from '../../logger';

/**
 * 可选 JWT：无 Authorization 头时按 Guest 放行（req.user = null，不打 warn）；
 * 显式携带 Bearer 时仍走完整 JWT 校验，坏/过期 Token 返回 401。
 */
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  private readonly logger: LoggerService;

  constructor(loggerService: LoggerService) {
    super();
    this.logger = loggerService.createLogger(OptionalJwtAuthGuard.name);
  }

  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<{
      headers?: { authorization?: string };
      user?: unknown;
    }>();
    const auth = String(req?.headers?.authorization ?? '').trim();
    if (!auth) {
      req.user = null;
      return true;
    }
    return super.canActivate(context);
  }

  handleRequest(err: unknown, user: unknown, info: unknown, context: ExecutionContext) {
    if (err || !user) {
      const req = context?.switchToHttp?.().getRequest?.();
      const infoMsg =
        info && typeof info === 'object' && 'message' in info
          ? String((info as { message?: unknown }).message ?? '')
          : '';
      const errMsg = err instanceof Error ? err.message : '';
      this.logger.warn({
        message: 'Optional JWT auth failed (explicit token present)',
        method: req?.method,
        url: req?.originalUrl || req?.url,
        ip: req?.ip,
        reason: infoMsg || errMsg || 'Unknown',
      });
    }
    return super.handleRequest(err, user, info, context);
  }
}
