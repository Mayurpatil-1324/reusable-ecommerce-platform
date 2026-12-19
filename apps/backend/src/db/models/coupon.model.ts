import mongoose, { Schema } from 'mongoose';
import type { Model } from 'mongoose';
import type { DiscountType } from '@platform/shared-types';
import { createBaseSchemaOptions } from '../conventions.js';

export interface CouponDocument {
  code: string;
  type: DiscountType;
  value: number;
  minOrderMinor?: number;
  maxDiscountMinor?: number;
  startsAt?: Date;
  expiresAt?: Date;
  usageLimit?: number;
  usedCount: number;
  active: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

const couponSchema = new Schema<CouponDocument>(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, maxLength: 40 },
    type: { type: String, required: true, enum: ['percentage', 'fixed'] },
    value: { type: Number, required: true, min: 0.01 },
    minOrderMinor: { type: Number, min: 0 },
    maxDiscountMinor: { type: Number, min: 0 },
    startsAt: { type: Date },
    expiresAt: { type: Date },
    usageLimit: { type: Number, min: 1 },
    usedCount: { type: Number, required: true, min: 0, default: 0 },
    active: { type: Boolean, required: true, default: true, index: true },
  },
  createBaseSchemaOptions({ collection: 'coupons' }),
);

export const CouponModel: Model<CouponDocument> =
  mongoose.models.Coupon ?? mongoose.model<CouponDocument>('Coupon', couponSchema);
