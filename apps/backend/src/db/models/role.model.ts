import mongoose, { Schema } from 'mongoose';
import type { Model } from 'mongoose';
import type { PermissionKey, UserRole } from '@platform/shared-types';
import { createBaseSchemaOptions } from '../conventions.js';

export interface RoleDocument {
  name: UserRole;
  description?: string;
  permissions: PermissionKey[];
  isSystem: boolean;
}

const roleSchema = new Schema<RoleDocument>(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      enum: ['customer', 'staff', 'manager', 'admin', 'super_admin'],
    },
    description: { type: String, trim: true, maxLength: 240 },
    permissions: [{ type: String, required: true }],
    isSystem: { type: Boolean, default: true },
  },
  createBaseSchemaOptions({ collection: 'roles' }),
);

export const RoleModel: Model<RoleDocument> =
  mongoose.models.Role ?? mongoose.model<RoleDocument>('Role', roleSchema);
