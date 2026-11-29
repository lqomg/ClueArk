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
 * 统一响应数据格式
 */
export interface Response<T> {
  code: number;
  data: T;
  message: string;
}

/**
 * 响应拦截器 - 统一返回格式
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
        // 仅当已是统一信封（code 为数字）时跳过包装。
        // 业务体若含字符串 code（如 impersonation ticket）必须继续包装，
        // 否则前端会把业务 code 当成失败码。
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
