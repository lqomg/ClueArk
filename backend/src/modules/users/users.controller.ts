import { Body, Controller, Get, NotFoundException, Post, Put, UseGuards } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ForbidImpersonationGuard } from '../auth/guards/forbid-impersonation.guard';
import { CurrentUser } from '../auth/decorators';
import { ChangePasswordDto, SaveProfileDto } from './dto';
import { toPlainObjectWithoutFields } from '../../common/utils';
import type { User } from './schemas/user.schema';

@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
  ) {}

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async getMe(@CurrentUser('userId') userId: string) {
    const user = await this.usersService.findByIdForMe(userId);
    if (!user) {
      throw new NotFoundException('user_not_found');
    }
    const plain = toPlainObjectWithoutFields<User>(user, ['password']);
    return { ...plain, hasPassword: user.hasPassword };
  }

  @Put('me/profile')
  @UseGuards(JwtAuthGuard)
  async saveProfile(@CurrentUser('userId') userId: string, @Body() body: SaveProfileDto) {
    const { user, localeChanged } = await this.usersService.updateProfile(userId, {
      username: body.username,
      timeZone: body.timeZone,
      locale: body.locale,
    });
    const me = await this.usersService.findByIdForMe(userId);
    const plain = toPlainObjectWithoutFields<User>(user, ['password']);
    return { ...plain, localeChanged, hasPassword: me?.hasPassword ?? false };
  }

  @Post('me/password')
  @UseGuards(JwtAuthGuard, ForbidImpersonationGuard)
  async changePassword(@CurrentUser('userId') userId: string, @Body() body: ChangePasswordDto) {
    const user = await this.usersService.updatePassword(userId, body.oldPassword, body.newPassword);
    // Old token invalid after passwordChangedAt; issue new token to keep session
    const access_token = this.jwtService.sign({
      ...(user.email ? { email: user.email } : {}),
      sub: String(user._id),
      role: user.role,
    });
    return { ok: true, access_token };
  }
}
