import mongoose, { Schema } from 'mongoose';
import type { Model } from 'mongoose';
import { createBaseSchemaOptions } from '../conventions.js';

export interface InventoryDocument {
  sku: string;
  productId: string;
  variantId?: string;
  onHand: number;
  reserved: number;
  lowStockThreshold: number;
  createdAt?: Date;
  updatedAt?: Date;
}

const inventorySchema = new Schema<InventoryDocument>(
  {
    sku: { type: String, required: true, unique: true, trim: true, maxLength: 64 },
    productId: { type: String, required: true, trim: true, index: true },
    variantId: { type: String, trim: true },
    onHand: { type: Number, required: true, min: 0, default: 0 },
    reserved: { type: Number, required: true, min: 0, default: 0 },
    lowStockThreshold: { type: Number, required: true, min: 0, default: 5 },
  },
  createBaseSchemaOptions({ collection: 'inventories' }),
);

inventorySchema.index({ onHand: 1, reserved: 1, lowStockThreshold: 1 });

export const InventoryModel: Model<InventoryDocument> =
  mongoose.models.Inventory ?? mongoose.model<InventoryDocument>('Inventory', inventorySchema);
