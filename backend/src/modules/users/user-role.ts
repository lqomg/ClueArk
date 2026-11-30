/** Site-wide user roles: DB, JWT, and validation must match here */
export const USER_ROLE_VALUES = ['user', 'admin'] as const;

export type UserRole = (typeof USER_ROLE_VALUES)[number];

export const USER_ROLE = {
  User: 'user',
  Admin: 'admin',
} as const satisfies Record<string, UserRole>;

/** Roles assignable when admin creates a user */
export const ADMIN_CREATABLE_ROLE_VALUES = ['user', 'admin'] as const;

export type AdminCreatableRole = (typeof ADMIN_CREATABLE_ROLE_VALUES)[number];
