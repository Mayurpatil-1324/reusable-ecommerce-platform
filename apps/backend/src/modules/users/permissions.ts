import type { PermissionKey, UserRole } from '@platform/shared-types';

export const ROLE_PERMISSIONS: Readonly<Record<UserRole, readonly PermissionKey[]>> = {
  customer: [],
  staff: ['catalog:read', 'orders:read', 'customers:read', 'support:manage'],
  manager: [
    'catalog:read',
    'catalog:write',
    'inventory:write',
    'orders:read',
    'orders:write',
    'customers:read',
    'reviews:moderate',
    'support:manage',
    'analytics:read',
    'cms:write',
  ],
  admin: [
    'catalog:read',
    'catalog:write',
    'inventory:write',
    'orders:read',
    'orders:write',
    'customers:read',
    'customers:write',
    'marketing:write',
    'cms:write',
    'reviews:moderate',
    'support:manage',
    'analytics:read',
    'settings:write',
    'audit:read',
  ],
  super_admin: [
    'catalog:read',
    'catalog:write',
    'inventory:write',
    'orders:read',
    'orders:write',
    'customers:read',
    'customers:write',
    'marketing:write',
    'cms:write',
    'reviews:moderate',
    'support:manage',
    'analytics:read',
    'settings:write',
    'roles:manage',
    'audit:read',
  ],
};

export function getEffectivePermissions(
  role: UserRole,
  extraPermissions: readonly PermissionKey[] = [],
): PermissionKey[] {
  return [...new Set([...ROLE_PERMISSIONS[role], ...extraPermissions])];
}
