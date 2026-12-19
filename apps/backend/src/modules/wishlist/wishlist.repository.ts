import type { Wishlist, WishlistItem } from '@platform/shared-types';
import { WishlistModel } from '../../db/models/wishlist.model.js';

export interface WishlistRepository {
  findByUserId(userId: string): Promise<Wishlist | null>;
  save(userId: string, items: WishlistItem[]): Promise<Wishlist>;
}

function mapWishlistDoc(doc: {
  _id: unknown;
  userId: string;
  items: { productId: string; variantId?: string; addedAt: Date }[];
  updatedAt?: Date;
}): Wishlist {
  return {
    id: String(doc._id),
    userId: doc.userId,
    items: (doc.items ?? []).map((item) => ({
      productId: item.productId,
      ...(item.variantId ? { variantId: item.variantId } : {}),
      addedAt: item.addedAt.toISOString(),
    })),
    updatedAt: (doc.updatedAt ?? new Date()).toISOString(),
  };
}

export const mongooseWishlistRepository: WishlistRepository = {
  async findByUserId(userId) {
    const doc = await WishlistModel.findOne({ userId }).lean();
    return doc ? mapWishlistDoc(doc) : null;
  },
  async save(userId, items) {
    const doc = await WishlistModel.findOneAndUpdate(
      { userId },
      {
        $set: {
          items: items.map((i) => ({
            productId: i.productId,
            variantId: i.variantId,
            addedAt: new Date(i.addedAt),
          })),
        },
      },
      { upsert: true, new: true },
    ).lean();
    return mapWishlistDoc(doc!);
  },
};
