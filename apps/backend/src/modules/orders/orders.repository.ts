import { Types } from 'mongoose';
import type {
  OrderStatus,
  OrderWithReservations,
  PaymentProviderKey,
  PaymentRecord,
  PaymentStatus,
  ShipmentRecord,
} from '@platform/shared-types';
import { OrderModel } from '../../db/models/order.model.js';
import { PaymentModel } from '../../db/models/payment.model.js';
import { ShipmentModel } from '../../db/models/shipment.model.js';

export interface OrderRepository {
  findById(id: string): Promise<OrderWithReservations | null>;
  findByIdempotencyKey(key: string): Promise<OrderWithReservations | null>;
  findByUserId(userId: string): Promise<OrderWithReservations[]>;
  findAll(): Promise<OrderWithReservations[]>;
  create(
    input: Omit<OrderWithReservations, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<OrderWithReservations>;
  updateStatus(
    id: string,
    patch: { status?: OrderStatus; paymentStatus?: PaymentStatus },
  ): Promise<OrderWithReservations | null>;
}

export interface PaymentRepository {
  findByOrderId(orderId: string): Promise<PaymentRecord | null>;
  findByProviderOrderId(provider: string, providerOrderId: string): Promise<PaymentRecord | null>;
  create(input: Omit<PaymentRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<PaymentRecord>;
  recordWebhookOutcome(input: {
    paymentId: string;
    eventId: string;
    status: PaymentStatus;
    providerPaymentId?: string;
    failureReason?: string;
  }): Promise<{ applied: boolean; payment: PaymentRecord | null }>;
}

export interface ShipmentRepository {
  findByOrderId(orderId: string): Promise<ShipmentRecord | null>;
  create(input: Omit<ShipmentRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<ShipmentRecord>;
}

function mapOrder(doc: {
  _id: unknown;
  orderNumber: string;
  userId: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentProvider: OrderWithReservations['paymentProvider'];
  items: OrderWithReservations['items'];
  shippingAddress: OrderWithReservations['shippingAddress'];
  billingAddress?: OrderWithReservations['billingAddress'];
  pricing: OrderWithReservations['pricing'];
  notes?: string;
  reservationIds: string[];
  idempotencyKey: string;
  couponCode?: string;
  createdAt?: Date;
  updatedAt?: Date;
}): OrderWithReservations {
  return {
    id: String(doc._id),
    orderNumber: doc.orderNumber,
    userId: doc.userId,
    status: doc.status,
    paymentStatus: doc.paymentStatus,
    paymentProvider: doc.paymentProvider,
    items: doc.items,
    shippingAddress: doc.shippingAddress,
    ...(doc.billingAddress ? { billingAddress: doc.billingAddress } : {}),
    pricing: doc.pricing,
    ...(doc.notes ? { notes: doc.notes } : {}),
    reservationIds: doc.reservationIds ?? [],
    idempotencyKey: doc.idempotencyKey,
    ...(doc.couponCode ? { couponCode: doc.couponCode } : {}),
    createdAt: (doc.createdAt ?? new Date()).toISOString(),
    updatedAt: (doc.updatedAt ?? new Date()).toISOString(),
  };
}

function mapPayment(doc: {
  _id: unknown;
  orderId: string;
  orderNumber: string;
  provider: PaymentRecord['provider'];
  providerOrderId?: string;
  providerPaymentId?: string;
  status: PaymentStatus;
  amount: PaymentRecord['amount'];
  isMock: boolean;
  idempotencyKey: string;
  processedEventIds: string[];
  failureReason?: string;
  createdAt?: Date;
  updatedAt?: Date;
}): PaymentRecord {
  return {
    id: String(doc._id),
    orderId: doc.orderId,
    orderNumber: doc.orderNumber,
    provider: doc.provider,
    ...(doc.providerOrderId ? { providerOrderId: doc.providerOrderId } : {}),
    ...(doc.providerPaymentId ? { providerPaymentId: doc.providerPaymentId } : {}),
    status: doc.status,
    amount: doc.amount,
    isMock: doc.isMock,
    idempotencyKey: doc.idempotencyKey,
    processedEventIds: doc.processedEventIds ?? [],
    ...(doc.failureReason ? { failureReason: doc.failureReason } : {}),
    createdAt: (doc.createdAt ?? new Date()).toISOString(),
    updatedAt: (doc.updatedAt ?? new Date()).toISOString(),
  };
}

function mapShipment(doc: {
  _id: unknown;
  orderId: string;
  orderNumber: string;
  provider: ShipmentRecord['provider'];
  trackingNumber?: string;
  status: ShipmentRecord['status'];
  isMock: boolean;
  estimatedDeliveryAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}): ShipmentRecord {
  return {
    id: String(doc._id),
    orderId: doc.orderId,
    orderNumber: doc.orderNumber,
    provider: doc.provider,
    ...(doc.trackingNumber ? { trackingNumber: doc.trackingNumber } : {}),
    status: doc.status,
    isMock: doc.isMock,
    ...(doc.estimatedDeliveryAt ? { estimatedDeliveryAt: doc.estimatedDeliveryAt.toISOString() } : {}),
    createdAt: (doc.createdAt ?? new Date()).toISOString(),
    updatedAt: (doc.updatedAt ?? new Date()).toISOString(),
  };
}

export const mongooseOrderRepository: OrderRepository = {
  async findById(id) {
    if (!Types.ObjectId.isValid(id)) return null;
    const doc = await OrderModel.findById(id).lean();
    return doc ? mapOrder(doc) : null;
  },
  async findByIdempotencyKey(key) {
    const doc = await OrderModel.findOne({ idempotencyKey: key }).lean();
    return doc ? mapOrder(doc) : null;
  },
  async findByUserId(userId) {
    const docs = await OrderModel.find({ userId }).sort({ createdAt: -1 }).lean();
    return docs.map(mapOrder);
  },
  async findAll() {
    const docs = await OrderModel.find().sort({ createdAt: -1 }).lean();
    return docs.map(mapOrder);
  },
  async create(input) {
    const doc = await OrderModel.create(input);
    return mapOrder(doc.toObject());
  },
  async updateStatus(id, patch) {
    if (!Types.ObjectId.isValid(id)) return null;
    const doc = await OrderModel.findByIdAndUpdate(
      id,
      { $set: patch },
      { new: true, runValidators: true },
    ).lean();
    return doc ? mapOrder(doc) : null;
  },
};

export const mongoosePaymentRepository: PaymentRepository = {
  async findByOrderId(orderId) {
    const doc = await PaymentModel.findOne({ orderId }).lean();
    return doc ? mapPayment(doc) : null;
  },
  async findByProviderOrderId(provider, providerOrderId) {
    const doc = await PaymentModel.findOne({
      provider: provider as PaymentProviderKey,
      providerOrderId,
    }).lean();
    return doc ? mapPayment(doc) : null;
  },
  async create(input) {
    const doc = await PaymentModel.create(input);
    return mapPayment(doc.toObject());
  },
  async recordWebhookOutcome({ paymentId, eventId, status, providerPaymentId, failureReason }) {
    if (!Types.ObjectId.isValid(paymentId)) return { applied: false, payment: null };
    const setFields: Record<string, unknown> = { status };
    if (providerPaymentId) setFields.providerPaymentId = providerPaymentId;
    if (failureReason) setFields.failureReason = failureReason;

    const updated = await PaymentModel.findOneAndUpdate(
      { _id: paymentId, processedEventIds: { $ne: eventId } },
      {
        $set: setFields,
        $addToSet: { processedEventIds: eventId },
      },
      { new: true },
    ).lean();

    if (!updated) {
      const existing = await PaymentModel.findById(paymentId).lean();
      return { applied: false, payment: existing ? mapPayment(existing) : null };
    }
    return { applied: true, payment: mapPayment(updated) };
  },
};

export const mongooseShipmentRepository: ShipmentRepository = {
  async findByOrderId(orderId) {
    const doc = await ShipmentModel.findOne({ orderId }).lean();
    return doc ? mapShipment(doc) : null;
  },
  async create(input) {
    const doc = await ShipmentModel.create({
      ...input,
      estimatedDeliveryAt: input.estimatedDeliveryAt ? new Date(input.estimatedDeliveryAt) : undefined,
    });
    return mapShipment(doc.toObject());
  },
};
