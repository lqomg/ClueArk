import { Module } from '@nestjs/common';
import { AuthCoreModule } from './auth-core.module';
import { AuthController } from './auth.controller';

/**
 * HTTP 认证路由；Worker 勿 import 本模块。
 * 全局限流见 AppModule 的 ThrottlerModule.forRoot。
 */
@Module({
  imports: [AuthCoreModule],
  controllers: [AuthController],
})
export class AuthModule {}
