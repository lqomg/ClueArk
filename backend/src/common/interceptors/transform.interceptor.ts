import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { SKIP_TRANSFORM_KEY } from '../decorators/skip-transform.decorator';

/**
 * Unified response data shape
 */
export interface Response<T> {
  code: number;
  data: T;
  message: string;
}

/**
 * Response interceptor — unified response shape
 */
@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<T, Response<T> | T> {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<Response<T> | T> {
    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_TRANSFORM_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skip) {
      return next.handle();
    }

    return next.handle().pipe(
      map((data) => {
        // Skip wrap only when already unified envelope (numeric code).
        // String code in body (e.g. impersonation ticket) must still be wrapped,
        // otherwise UI treats business code as error code.
        if (data && typeof data === 'object' && typeof (data as { code?: unknown }).code === 'number') {
          return data;
        }

        return {
          code: 200,
          data: data,
          message: 'success',
        };
      }),
    );
  }
}
