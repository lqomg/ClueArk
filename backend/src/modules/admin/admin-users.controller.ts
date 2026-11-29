import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators';
import { AdminGuard } from './guards/admin.guard';
import { UsersService } from '../users/users.service';
import { ImpersonationService } from '../auth/impersonation.service';
import { AdminUserActiveDto } from './dto/admin-user-active.dto';
import { AdminCreateUserDto } from './dto/admin-create-user.dto';
import { AdminUserRoleDto } from './dto/admin-user-role.dto';
import { AdminResetPasswordDto } from './dto/admin-reset-password.dto';
import { toPlainObjectWithoutFields } from '../../common/utils/mongoose.utils';
import type { User } from '../users/schemas/user.schema';
import { USER_ROLE } from '../users/user-role';

@Controller('admin/users')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminUsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly impersonationService: ImpersonationService,
  ) {}

  @Post()
  async create(@Body() body: AdminCreateUserDto) {
    const u = await this.usersService.createUserByAdmin({
      email: body.email,
      password: body.password,
      username: body.username,
      role: body.role,
    });
    return toPlainObjectWithoutFields<User>(u, ['password']);
  }

  @Get()
  async list(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('pageSize', new DefaultValuePipe(20), ParseIntPipe) pageSize: number,
    @Query('search') search?: string,
    @Query('role') role?: string,
    @Query('isActive') isActiveRaw?: string,
  ) {
    let isActive: boolean | undefined;
    if (isActiveRaw === 'true' || isActiveRaw === '1') isActive = true;
    else if (isActiveRaw === 'false' || isActiveRaw === '0') isActive = false;
    return this.usersService.listUsersForAdmin(page, pageSize, {
      search,
      role: role === USER_ROLE.Admin || role === USER_ROLE.User ? role : undefined,
      isActive,
    });
  }

  @Get(':id')
  async detail(@Param('id') id: string) {
    return this.usersService.getUserDetailForAdmin(id);
  }

  @Patch(':id/active')
  async setActive(
    @CurrentUser('userId') adminId: string,
    @Param('id') id: string,
    @Body() body: AdminUserActiveDto,
  ) {
    const u = await this.usersService.setUserActive(adminId, id, body.isActive);
    return toPlainObjectWithoutFields<User>(u, ['password']);
  }

  @Patch(':id/role')
  async setRole(
    @CurrentUser('userId') adminId: string,
    @Param('id') id: string,
    @Body() body: AdminUserRoleDto,
  ) {
    const u = await this.usersService.setUserRole(adminId, id, body.role);
    return toPlainObjectWithoutFields<User>(u, ['password']);
  }

  @Post(':id/reset-password')
  async resetPassword(@Param('id') id: string, @Body() body: AdminResetPasswordDto) {
    await this.usersService.adminResetPassword(id, body.newPassword);
    return { ok: true };
  }

  @Post(':id/impersonate')
  impersonate(@CurrentUser('userId') adminId: string, @Param('id') id: string) {
    return this.impersonationService.issueCode(adminId, id);
  }
}
