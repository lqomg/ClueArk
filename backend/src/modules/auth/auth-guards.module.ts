import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { User, UserSchema } from '../users/schemas/user.schema';
import { JwtStrategy } from './strategies/jwt.strategy';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from './guards/optional-jwt-auth.guard';
import { ForbidImpersonationGuard } from './guards/forbid-impersonation.guard';

/**
 * JWT validation and guards only; no UsersModule / AuthService.
 * For modules that only need @UseGuards(JwtAuthGuard).
 */
@Module({
  imports: [
    PassportModule,
    MongooseModule.forFeature([{ name: User.name, schema: UserSchema }]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET'),
        signOptions: { expiresIn: configService.get<string>('JWT_EXPIRES_IN') || '7d' },
      }),
      inject: [ConfigService],
    }),
  ],
  providers: [JwtStrategy, JwtAuthGuard, OptionalJwtAuthGuard, ForbidImpersonationGuard],
  exports: [
    JwtAuthGuard,
    OptionalJwtAuthGuard,
    ForbidImpersonationGuard,
    JwtModule,
    PassportModule,
  ],
})
export class AuthGuardsModule {}
