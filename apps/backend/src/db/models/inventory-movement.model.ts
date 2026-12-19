import mongoose, { Schema } from 'mongoose';
import type { Model } from 'mongoose';
import type { InventoryMovementType } from '@platform/shared-types';
import { createBaseSchemaOptions } from '../conventions.js';

export interface InventoryMovementDocument {
  sku: string;
  productId: string;
  variantId?: string;
  type: InventoryMovementType;
  deltaOnHand: number;
  deltaReserved: number;
  balanceOnHand: number;
  balanceReserved: number;
  reason: string;
  referenceId?: string;
  actorUserId?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const inventoryMovementSchema = new Schema<InventoryMovementDocument>(
  {
    sku: { type: String, required: true, trim: true, maxLength: 64, index: true },
    productId: { type: String, required: true, trim: true, index: true },
    variantId: { type: String, trim: true },
    type: {
      type: String,
      required: true,
      enum: [
        'initial_stock',
        'restock',
        'manual_adjustment',
        'order_reservation',
        'reservation_release',
        'order_deduction',
        'return_restock',
        'damage_writeoff',
      ],
    },
    deltaOnHand: { type: Number, required: true },
    deltaReserved: { type: Number, required: true },
    balanceOnHand: { type: Number, required: true, min: 0 },
    balanceReserved: { type: Number, required: true, min: 0 },
    reason: { type: String, required: true, trim: true, maxLength: 240 },
    referenceId: { type: String, trim: true, maxLength: 128, index: true },
    actorUserId: { type: String, trim: true },
  },
  createBaseSchemaOptions({ collection: 'inventory_movements' }),
);

inventoryMovementSchema.index({ sku: 1, createdAt: -1 });

export const InventoryMovementModel: Model<InventoryMovementDocument> =
  mongoose.models.InventoryMovement ??
  mongoose.model<InventoryMovementDocument>('InventoryMovement', inventoryMovementSchema);
