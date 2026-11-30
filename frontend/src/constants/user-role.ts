/**
 * 须与 backend/src/modules/users/user-role.ts 保持一致
 */
export const USER_ROLE_VALUES = ['user', 'admin'] as const;

export type UserRole = (typeof USER_ROLE_VALUES)[number];
