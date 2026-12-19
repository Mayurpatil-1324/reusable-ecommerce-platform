import mongoose, { Schema } from 'mongoose';
import type { Model } from 'mongoose';
import { createBaseSchemaOptions } from '../conventions.js';

export interface WishlistDocument {
  userId: string;
  items: { productId: string; variantId?: string; addedAt: Date }[];
  createdAt?: Date;
  updatedAt?: Date;
}

const wishlistSchema = new Schema<WishlistDocument>(
  {
    userId: { type: String, required: true, unique: true, index: true },
    items: {
      type: [
        new Schema(
          {
            productId: { type: String, required: true },
            variantId: { type: String },
            addedAt: { type: Date, required: true, default: Date.now },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
  },
  createBaseSchemaOptions({ collection: 'wishlists' }),
);

export const WishlistModel: Model<WishlistDocument> =
  mongoose.models.Wishlist ?? mongoose.model<WishlistDocument>('Wishlist', wishlistSchema);
