import { IsIn } from 'class-validator';
import { ADMIN_CREATABLE_ROLE_VALUES, type AdminCreatableRole } from '../../users/user-role';

export class AdminUserRoleDto {
  @IsIn([...ADMIN_CREATABLE_ROLE_VALUES])
  role: AdminCreatableRole;
}
