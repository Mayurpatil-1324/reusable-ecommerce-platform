import type { PermissionKey, UserRole } from '@platform/shared-types';

export interface AdminSessionUser {
  userId: string;
  email: string;
  role: UserRole;
  permissions: PermissionKey[];
}

export function canAccessAdmin(user: AdminSessionUser | null): boolean {
  if (!user) return false;
  return user.role !== 'customer' && user.permissions.length > 0;
}

export function hasPermission(
  user: AdminSessionUser | null,
  permission: PermissionKey,
): boolean {
  if (!user) return false;
  return user.permissions.includes(permission);
}
