import { Module } from '@nestjs/common';
import { AuthCoreModule } from './auth-core.module';
import { AuthController } from './auth.controller';

/**
 * HTTP auth routes; workers must not import this module.
 * Global rate limit: AppModule ThrottlerModule.forRoot.
 */
@Module({
  imports: [AuthCoreModule],
  controllers: [AuthController],
})
export class AuthModule {}
