import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard';

function mockContext(authHeader?: string): {
  context: ExecutionContext;
  req: { headers: { authorization?: string }; user?: unknown; method: string; url: string; ip: string };
} {
  const req = {
    headers: authHeader ? { authorization: authHeader } : {},
    user: undefined as unknown,
    method: 'GET',
    url: '/api/monitors/official',
    ip: '127.0.0.1',
  };
  const context = {
    switchToHttp: () => ({
      getRequest: () => req,
    }),
  } as ExecutionContext;
  return { context, req };
}

describe('OptionalJwtAuthGuard', () => {
  const loggerService = {
    createLogger: () => ({
      warn: jest.fn(),
      log: jest.fn(),
      debug: jest.fn(),
      error: jest.fn(),
    }),
  };

  it('allows guest when Authorization header is absent', () => {
    const guard = new OptionalJwtAuthGuard(loggerService as never);
    const { context, req } = mockContext();
    expect(guard.canActivate(context)).toBe(true);
    expect(req.user).toBeNull();
  });

  it('allows guest when Authorization header is blank', () => {
    const guard = new OptionalJwtAuthGuard(loggerService as never);
    const { context, req } = mockContext('   ');
    expect(guard.canActivate(context)).toBe(true);
    expect(req.user).toBeNull();
  });

  it('delegates to AuthGuard when Bearer token is present', () => {
    const guard = new OptionalJwtAuthGuard(loggerService as never);
    const { context } = mockContext('Bearer bad.token.here');
    const superCan = jest
      .spyOn(Object.getPrototypeOf(OptionalJwtAuthGuard.prototype), 'canActivate')
      .mockReturnValue(false);
    try {
      expect(guard.canActivate(context)).toBe(false);
      expect(superCan).toHaveBeenCalled();
    } finally {
      superCan.mockRestore();
    }
  });

  it('handleRequest still rejects invalid explicit token via parent', () => {
    const guard = new OptionalJwtAuthGuard(loggerService as never);
    const { context } = mockContext('Bearer expired');
    expect(() =>
      guard.handleRequest(null, null, { message: 'jwt expired' }, context),
    ).toThrow(UnauthorizedException);
  });
});
