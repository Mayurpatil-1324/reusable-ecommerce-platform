import mongoose, { Schema } from 'mongoose';
import type { Model } from 'mongoose';
import type { CurrencyCode } from '@platform/shared-types';
import { createBaseSchemaOptions } from '../conventions.js';

export interface CartItemSubdoc {
  id: string;
  productId: string;
  variantId?: string;
  sku: string;
  name: string;
  variantName?: string;
  quantity: number;
  unitPrice: { amountMinor: number; currency: CurrencyCode };
  imageUrl?: string;
}

export interface CartDocument {
  userId: string;
  currency: CurrencyCode;
  items: CartItemSubdoc[];
  appliedCouponCode?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const cartItemSchema = new Schema<CartItemSubdoc>(
  {
    id: { type: String, required: true },
    productId: { type: String, required: true },
    variantId: { type: String },
    sku: { type: String, required: true, trim: true },
    name: { type: String, required: true },
    variantName: { type: String },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: {
      amountMinor: { type: Number, required: true, min: 0 },
      currency: { type: String, required: true, enum: ['INR', 'USD', 'EUR', 'GBP', 'AED'] },
    },
    imageUrl: { type: String },
  },
  { _id: false },
);

const cartSchema = new Schema<CartDocument>(
  {
    userId: { type: String, required: true, unique: true, index: true },
    currency: { type: String, required: true, enum: ['INR', 'USD', 'EUR', 'GBP', 'AED'] },
    items: { type: [cartItemSchema], default: [] },
    appliedCouponCode: { type: String, uppercase: true, trim: true },
  },
  createBaseSchemaOptions({ collection: 'carts' }),
);

export const CartModel: Model<CartDocument> =
  mongoose.models.Cart ?? mongoose.model<CartDocument>('Cart', cartSchema);
