import mongoose, { Schema } from 'mongoose';
import type { Model } from 'mongoose';
import type { ShipmentStatus, ShippingProviderKey } from '@platform/shared-types';
import { createBaseSchemaOptions } from '../conventions.js';

export interface ShipmentDocument {
  orderId: string;
  orderNumber: string;
  provider: ShippingProviderKey;
  trackingNumber?: string;
  status: ShipmentStatus;
  isMock: boolean;
  estimatedDeliveryAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const shipmentSchema = new Schema<ShipmentDocument>(
  {
    orderId: { type: String, required: true, index: true },
    orderNumber: { type: String, required: true },
    provider: { type: String, required: true, enum: ['mock', 'shiprocket', 'delhivery', 'manual'] },
    trackingNumber: { type: String, trim: true },
    status: {
      type: String,
      required: true,
      enum: ['pending', 'label_created', 'in_transit', 'out_for_delivery', 'delivered', 'cancelled'],
      default: 'pending',
    },
    isMock: { type: Boolean, required: true, default: false },
    estimatedDeliveryAt: { type: Date },
  },
  createBaseSchemaOptions({ collection: 'shipments' }),
);

export const ShipmentModel: Model<ShipmentDocument> =
  mongoose.models.Shipment ?? mongoose.model<ShipmentDocument>('Shipment', shipmentSchema);
