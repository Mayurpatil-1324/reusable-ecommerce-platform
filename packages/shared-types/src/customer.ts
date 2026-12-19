import type { EntityId, ImageAsset, IsoDateString } from './common.js';

export type UserRole = 'customer' | 'staff' | 'manager' | 'admin' | 'super_admin';

export type PermissionKey =
  | 'catalog:read'
  | 'catalog:write'
  | 'inventory:write'
  | 'orders:read'
  | 'orders:write'
  | 'customers:read'
  | 'customers:write'
  | 'marketing:write'
  | 'cms:write'
  | 'reviews:moderate'
  | 'support:manage'
  | 'analytics:read'
  | 'settings:write'
  | 'roles:manage'
  | 'audit:read';

export interface Address {
  id: EntityId;
  label?: string;
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  countryCode: string;
  isDefaultShipping?: boolean;
  isDefaultBilling?: boolean;
}

export interface CustomerSummary {
  id: EntityId;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  role: UserRole;
  avatar?: ImageAsset;
  emailVerified: boolean;
}

export interface UserProfile extends CustomerSummary {
  addresses: Address[];
  permissions: PermissionKey[];
  createdAt: IsoDateString;
  updatedAt: IsoDateString;
}

export interface AuthSessionMeta {
  sessionId: EntityId;
  userId: EntityId;
  role: UserRole;
  expiresAt: IsoDateString;
  lastActiveAt: IsoDateString;
}
