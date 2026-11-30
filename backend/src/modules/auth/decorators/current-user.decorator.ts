import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/**
 * Decorator for the authenticated user.
 * Examples:
 * @CurrentUser() userId: string
 * @CurrentUser('email') email: string
 * @CurrentUser() user: { userId: string; email: string }
 */
export const CurrentUser = createParamDecorator(
  (data: string | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user;

    // When a field name is given, return that property
    return data ? user?.[data] : user;
  },
);
