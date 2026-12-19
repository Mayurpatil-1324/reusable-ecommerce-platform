import mongoose, { Schema } from 'mongoose';
import type { Model } from 'mongoose';
import type { Money, PaymentProviderKey, PaymentStatus } from '@platform/shared-types';
import { createBaseSchemaOptions } from '../conventions.js';

export interface PaymentDocument {
  orderId: string;
  orderNumber: string;
  provider: PaymentProviderKey;
  providerOrderId?: string;
  providerPaymentId?: string;
  status: PaymentStatus;
  amount: Money;
  isMock: boolean;
  idempotencyKey: string;
  processedEventIds: string[];
  failureReason?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const paymentSchema = new Schema<PaymentDocument>(
  {
    orderId: { type: String, required: true, index: true },
    orderNumber: { type: String, required: true },
    provider: { type: String, required: true, enum: ['razorpay', 'mock', 'cod'] },
    providerOrderId: { type: String, trim: true },
    providerPaymentId: { type: String, trim: true },
    status: {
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
    amount: {
      amountMinor: { type: Number, required: true, min: 0 },
      currency: { type: String, required: true, enum: ['INR', 'USD', 'EUR', 'GBP', 'AED'] },
    },
    isMock: { type: Boolean, required: true, default: false },
    idempotencyKey: { type: String, required: true, unique: true, trim: true },
    processedEventIds: { type: [String], default: [] },
    failureReason: { type: String, maxLength: 240 },
  },
  createBaseSchemaOptions({ collection: 'payments' }),
);

paymentSchema.index({ provider: 1, providerOrderId: 1 }, { sparse: true });

export const PaymentModel: Model<PaymentDocument> =
  mongoose.models.Payment ?? mongoose.model<PaymentDocument>('Payment', paymentSchema);
