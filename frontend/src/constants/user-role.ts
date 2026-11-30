/**
 * Must stay aligned with backend/src/modules/users/user-role.ts
 */
export const USER_ROLE_VALUES = ['user', 'admin'] as const;

export type UserRole = (typeof USER_ROLE_VALUES)[number];
