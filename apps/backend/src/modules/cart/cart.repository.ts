import type { CurrencyCode } from '@platform/shared-types';
import { CartModel } from '../../db/models/cart.model.js';

export interface StoredCartItem {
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

export interface StoredCart {
  id: string;
  userId: string;
  currency: CurrencyCode;
  items: StoredCartItem[];
  appliedCouponCode?: string;
  updatedAt: string;
}

export interface CartRepository {
  findByUserId(userId: string): Promise<StoredCart | null>;
  save(cart: Omit<StoredCart, 'id' | 'updatedAt'>): Promise<StoredCart>;
  clear(userId: string): Promise<void>;
}

function mapCartDoc(doc: {
  _id: unknown;
  userId: string;
  currency: CurrencyCode;
  items: StoredCartItem[];
  appliedCouponCode?: string;
  updatedAt?: Date;
}): StoredCart {
  return {
    id: String(doc._id),
    userId: doc.userId,
    currency: doc.currency,
    items: doc.items ?? [],
    ...(doc.appliedCouponCode ? { appliedCouponCode: doc.appliedCouponCode } : {}),
    updatedAt: (doc.updatedAt ?? new Date()).toISOString(),
  };
}

export const mongooseCartRepository: CartRepository = {
  async findByUserId(userId) {
    const doc = await CartModel.findOne({ userId }).lean();
    return doc ? mapCartDoc(doc) : null;
  },

  async save(cart) {
    const doc = await CartModel.findOneAndUpdate(
      { userId: cart.userId },
      {
        $set: {
          currency: cart.currency,
          items: cart.items,
          appliedCouponCode: cart.appliedCouponCode,
        },
      },
      { upsert: true, new: true, runValidators: true },
    ).lean();
    return mapCartDoc(doc!);
  },

  async clear(userId) {
    await CartModel.updateOne(
      { userId },
      { $set: { items: [] }, $unset: { appliedCouponCode: '' } },
    );
  },
};
