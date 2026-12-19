import mongoose, { Schema } from 'mongoose';
import type { Model } from 'mongoose';
import { createBaseSchemaOptions } from '../conventions.js';

export type ReservationStatus = 'active' | 'committed' | 'released' | 'expired';

export interface StockReservationDocument {
  sku: string;
  orderId: string;
  quantity: number;
  status: ReservationStatus;
  expiresAt: Date;
  reason?: string;
  actorUserId?: string;
  releasedAt?: Date;
  committedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const stockReservationSchema = new Schema<StockReservationDocument>(
  {
    sku: { type: String, required: true, trim: true, maxLength: 64 },
    orderId: { type: String, required: true, trim: true, maxLength: 128 },
    quantity: { type: Number, required: true, min: 1 },
    status: {
      type: String,
      required: true,
      enum: ['active', 'committed', 'released', 'expired'],
      default: 'active',
    },
    expiresAt: { type: Date, required: true },
    reason: { type: String, trim: true, maxLength: 240 },
    actorUserId: { type: String, trim: true },
    releasedAt: { type: Date },
    committedAt: { type: Date },
  },
  createBaseSchemaOptions({ collection: 'stock_reservations' }),
);

stockReservationSchema.index({ sku: 1, status: 1, expiresAt: 1 });
stockReservationSchema.index({ orderId: 1, status: 1 });

export const StockReservationModel: Model<StockReservationDocument> =
  mongoose.models.StockReservation ??
  mongoose.model<StockReservationDocument>('StockReservation', stockReservationSchema);
