import { Types } from 'mongoose';
import type {
  InventoryMovementRecord,
  InventoryMovementType,
  InventoryRecord,
  InventoryReservation,
} from '@platform/shared-types';
import { InventoryModel } from '../../db/models/inventory.model.js';
import { InventoryMovementModel } from '../../db/models/inventory-movement.model.js';
import { StockReservationModel } from '../../db/models/stock-reservation.model.js';

export interface InventoryRepository {
  findBySku(sku: string): Promise<InventoryRecord | null>;
  ensureSku(input: {
    sku: string;
    productId: string;
    variantId?: string;
    lowStockThreshold?: number;
  }): Promise<InventoryRecord>;
  /** Atomically adjusts onHand while enforcing onHand >= 0 and (onHand - reserved) >= 0. */
  adjustOnHandAtomic(input: {
    sku: string;
    deltaOnHand: number;
    lowStockThreshold?: number;
  }): Promise<InventoryRecord | null>;
  /** Atomically increments reserved ONLY when available stock >= quantity. */
  reserveStockAtomic(sku: string, quantity: number): Promise<InventoryRecord | null>;
  /** Atomically decrements reserved when releasing or expiring a reservation. */
  releaseReservedAtomic(sku: string, quantity: number): Promise<InventoryRecord | null>;
  /** Atomically decrements both onHand and reserved when committing confirmed payment. */
  commitReservedAtomic(sku: string, quantity: number): Promise<InventoryRecord | null>;

  recordMovement(input: Omit<InventoryMovementRecord, 'id' | 'createdAt'>): Promise<InventoryMovementRecord>;
  listMovementsBySku(sku: string, limit?: number): Promise<InventoryMovementRecord[]>;

  createReservation(input: Omit<InventoryReservation, 'id'>): Promise<InventoryReservation>;
  findReservationById(id: string): Promise<InventoryReservation | null>;
  transitionReservationStatus(
    id: string,
    from: 'active',
    to: 'committed' | 'released' | 'expired',
    timestampIso: string,
  ): Promise<InventoryReservation | null>;
  findExpiredActiveReservations(nowIso: string, sku?: string): Promise<InventoryReservation[]>;
}

function mapInventoryDoc(doc: {
  sku: string;
  productId: string;
  variantId?: string;
  onHand: number;
  reserved: number;
  lowStockThreshold: number;
  updatedAt?: Date;
}): InventoryRecord {
  return {
    sku: doc.sku,
    productId: doc.productId,
    ...(doc.variantId ? { variantId: doc.variantId } : {}),
    onHand: doc.onHand,
    reserved: doc.reserved,
    lowStockThreshold: doc.lowStockThreshold,
    updatedAt: (doc.updatedAt ?? new Date()).toISOString(),
  };
}

function mapMovementDoc(doc: {
  _id: unknown;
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
}): InventoryMovementRecord {
  return {
    id: String(doc._id),
    sku: doc.sku,
    productId: doc.productId,
    ...(doc.variantId ? { variantId: doc.variantId } : {}),
    type: doc.type,
    deltaOnHand: doc.deltaOnHand,
    deltaReserved: doc.deltaReserved,
    balanceOnHand: doc.balanceOnHand,
    balanceReserved: doc.balanceReserved,
    reason: doc.reason,
    ...(doc.referenceId ? { referenceId: doc.referenceId } : {}),
    ...(doc.actorUserId ? { actorUserId: doc.actorUserId } : {}),
    createdAt: (doc.createdAt ?? new Date()).toISOString(),
  };
}

function mapReservationDoc(doc: {
  _id: unknown;
  orderId: string;
  sku: string;
  quantity: number;
  expiresAt: Date;
  status: InventoryReservation['status'];
  reason?: string;
  actorUserId?: string;
  releasedAt?: Date;
  committedAt?: Date;
}): InventoryReservation {
  return {
    id: String(doc._id),
    orderId: doc.orderId,
    sku: doc.sku,
    quantity: doc.quantity,
    expiresAt: doc.expiresAt.toISOString(),
    status: doc.status,
    ...(doc.reason ? { reason: doc.reason } : {}),
    ...(doc.actorUserId ? { actorUserId: doc.actorUserId } : {}),
    ...(doc.releasedAt ? { releasedAt: doc.releasedAt.toISOString() } : {}),
    ...(doc.committedAt ? { committedAt: doc.committedAt.toISOString() } : {}),
  };
}

export const mongooseInventoryRepository: InventoryRepository = {
  async findBySku(sku) {
    const doc = await InventoryModel.findOne({ sku }).lean();
    return doc ? mapInventoryDoc(doc) : null;
  },

  async ensureSku(input) {
    const doc = await InventoryModel.findOneAndUpdate(
      { sku: input.sku },
      {
        $setOnInsert: {
          sku: input.sku,
          productId: input.productId,
          ...(input.variantId ? { variantId: input.variantId } : {}),
          onHand: 0,
          reserved: 0,
          lowStockThreshold: input.lowStockThreshold ?? 5,
        },
      },
      { upsert: true, new: true },
    ).lean();
    return mapInventoryDoc(doc!);
  },

  async adjustOnHandAtomic({ sku, deltaOnHand, lowStockThreshold }) {
    const filter: Record<string, unknown> = { sku };
    if (deltaOnHand < 0) {
      // Ensure (onHand + deltaOnHand) >= reserved AND >= 0 atomically
      filter.$expr = {
        $and: [
          { $gte: [{ $add: ['$onHand', deltaOnHand] }, 0] },
          { $gte: [{ $subtract: [{ $add: ['$onHand', deltaOnHand] }, '$reserved'] }, 0] },
        ],
      };
    }

    const update: Record<string, unknown> = { $inc: { onHand: deltaOnHand } };
    if (lowStockThreshold !== undefined) {
      update.$set = { lowStockThreshold };
    }

    const doc = await InventoryModel.findOneAndUpdate(filter, update, { new: true }).lean();
    return doc ? mapInventoryDoc(doc) : null;
  },

  async reserveStockAtomic(sku, quantity) {
    const doc = await InventoryModel.findOneAndUpdate(
      {
        sku,
        $expr: { $gte: [{ $subtract: ['$onHand', '$reserved'] }, quantity] },
      },
      { $inc: { reserved: quantity } },
      { new: true },
    ).lean();
    return doc ? mapInventoryDoc(doc) : null;
  },

  async releaseReservedAtomic(sku, quantity) {
    const doc = await InventoryModel.findOneAndUpdate(
      {
        sku,
        reserved: { $gte: quantity },
      },
      { $inc: { reserved: -quantity } },
      { new: true },
    ).lean();
    return doc ? mapInventoryDoc(doc) : null;
  },

  async commitReservedAtomic(sku, quantity) {
    const doc = await InventoryModel.findOneAndUpdate(
      {
        sku,
        onHand: { $gte: quantity },
        reserved: { $gte: quantity },
      },
      { $inc: { onHand: -quantity, reserved: -quantity } },
      { new: true },
    ).lean();
    return doc ? mapInventoryDoc(doc) : null;
  },

  async recordMovement(input) {
    const doc = await InventoryMovementModel.create(input);
    return mapMovementDoc(doc.toObject());
  },

  async listMovementsBySku(sku, limit = 50) {
    const docs = await InventoryMovementModel.find({ sku })
      .sort({ createdAt: -1 })
      .limit(Math.min(200, Math.max(1, limit)))
      .lean();
    return docs.map(mapMovementDoc);
  },

  async createReservation(input) {
    const doc = await StockReservationModel.create({
      ...input,
      expiresAt: new Date(input.expiresAt),
    });
    return mapReservationDoc(doc.toObject());
  },

  async findReservationById(id) {
    if (!Types.ObjectId.isValid(id)) return null;
    const doc = await StockReservationModel.findById(id).lean();
    return doc ? mapReservationDoc(doc) : null;
  },

  async transitionReservationStatus(id, from, to, timestampIso) {
    if (!Types.ObjectId.isValid(id)) return null;
    const setFields: Record<string, unknown> = { status: to };
    if (to === 'committed') setFields.committedAt = new Date(timestampIso);
    if (to === 'released' || to === 'expired') setFields.releasedAt = new Date(timestampIso);

    const doc = await StockReservationModel.findOneAndUpdate(
      { _id: id, status: from },
      { $set: setFields },
      { new: true },
    ).lean();
    return doc ? mapReservationDoc(doc) : null;
  },

  async findExpiredActiveReservations(nowIso, sku) {
    const query: Record<string, unknown> = {
      status: 'active',
      expiresAt: { $lte: new Date(nowIso) },
    };
    if (sku) query.sku = sku;
    const docs = await StockReservationModel.find(query).lean();
    return docs.map(mapReservationDoc);
  },
};
