import mongoose, { Schema } from 'mongoose';
import type { Model } from 'mongoose';
import type { PermissionKey, UserRole } from '@platform/shared-types';
import { createBaseSchemaOptions } from '../conventions.js';

export interface UserDocument {
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  phone?: string;
  role: UserRole;
  extraPermissions: PermissionKey[];
  emailVerified: boolean;
  isActive: boolean;
  lastLoginAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const userSchema = new Schema<UserDocument>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxLength: 254,
    },
    passwordHash: { type: String, required: true, select: false },
    firstName: { type: String, required: true, trim: true, maxLength: 80 },
    lastName: { type: String, required: true, trim: true, maxLength: 80 },
    phone: { type: String, trim: true, maxLength: 20 },
    role: {
      type: String,
      required: true,
      enum: ['customer', 'staff', 'manager', 'admin', 'super_admin'],
      default: 'customer',
      index: true,
    },
    extraPermissions: [{ type: String }],
    emailVerified: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true, index: true },
    lastLoginAt: { type: Date },
  },
  createBaseSchemaOptions({ collection: 'users' }),
);

export const UserModel: Model<UserDocument> =
  mongoose.models.User ?? mongoose.model<UserDocument>('User', userSchema);
