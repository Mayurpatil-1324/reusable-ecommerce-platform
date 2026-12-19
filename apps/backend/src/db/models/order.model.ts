import mongoose, { Schema } from 'mongoose';
import type { Model } from 'mongoose';
import type {
  Address,
  OrderItemSnapshot,
  OrderStatus,
  PaymentProviderKey,
  PaymentStatus,
  PricingBreakdown,
} from '@platform/shared-types';
import { createBaseSchemaOptions } from '../conventions.js';

export interface OrderDocument {
  orderNumber: string;
  userId: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentProvider: PaymentProviderKey;
  items: OrderItemSnapshot[];
  shippingAddress: Address;
  billingAddress?: Address;
  pricing: PricingBreakdown;
  notes?: string;
  reservationIds: string[];
  idempotencyKey: string;
  couponCode?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const orderSchema = new Schema<OrderDocument>(
  {
    orderNumber: { type: String, required: true, unique: true, trim: true },
    userId: { type: String, required: true, index: true },
    status: {
      type: String,
      required: true,
      enum: [
        'pending',
        'confirmed',
        'processing',
        'packed',
        'shipped',
        'out_for_delivery',
        'delivered',
        'cancelled',
        'payment_failed',
        'return_requested',
        'returned',
        'refund_initiated',
        'refunded',
      ],
      default: 'pending',
    },
    paymentStatus: {
      type: String,
      required: true,
      enum: [
        'pending',
        'authorized',
        'captured',
        'failed',
        'refund_pending',
        'refunded',
        'partially_refunded',
      ],
      default: 'pending',
    },
    paymentProvider: { type: String, required: true, enum: ['razorpay', 'mock', 'cod'] },
    // Immutable purchase-time snapshots (never mutate after creation)
    items: { type: Schema.Types.Mixed, required: true },
    shippingAddress: { type: Schema.Types.Mixed, required: true },
    billingAddress: { type: Schema.Types.Mixed },
    pricing: { type: Schema.Types.Mixed, required: true },
    notes: { type: String, maxLength: 500 },
    reservationIds: { type: [String], default: [] },
    idempotencyKey: { type: String, required: true, unique: true, trim: true },
    couponCode: { type: String, uppercase: true, trim: true },
  },
  createBaseSchemaOptions({ collection: 'orders' }),
);

orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });

export const OrderModel: Model<OrderDocument> =
  mongoose.models.Order ?? mongoose.model<OrderDocument>('Order', orderSchema);
