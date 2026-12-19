import type { CouponRule } from '@platform/shared-types';
import { CouponModel } from '../../db/models/coupon.model.js';

export interface StoredCoupon extends CouponRule {
  id: string;
}

export interface CouponRepository {
  findAll(): Promise<StoredCoupon[]>;
  findByCode(code: string): Promise<StoredCoupon | null>;
  create(input: Omit<StoredCoupon, 'id' | 'usedCount'>): Promise<StoredCoupon>;
  updateByCode(
    code: string,
    patch: Partial<Omit<StoredCoupon, 'id' | 'code'>>,
  ): Promise<StoredCoupon | null>;
  incrementUsage(code: string): Promise<StoredCoupon | null>;
}

function mapCouponDoc(doc: {
  _id: unknown;
  code: string;
  type: CouponRule['type'];
  value: number;
  minOrderMinor?: number;
  maxDiscountMinor?: number;
  startsAt?: Date;
  expiresAt?: Date;
  usageLimit?: number;
  usedCount: number;
  active: boolean;
}): StoredCoupon {
  return {
    id: String(doc._id),
    code: doc.code,
    type: doc.type,
    value: doc.value,
    ...(doc.minOrderMinor !== undefined ? { minOrderMinor: doc.minOrderMinor } : {}),
    ...(doc.maxDiscountMinor !== undefined ? { maxDiscountMinor: doc.maxDiscountMinor } : {}),
    ...(doc.startsAt ? { startsAt: doc.startsAt.toISOString() } : {}),
    ...(doc.expiresAt ? { expiresAt: doc.expiresAt.toISOString() } : {}),
    ...(doc.usageLimit !== undefined ? { usageLimit: doc.usageLimit } : {}),
    usedCount: doc.usedCount,
    active: doc.active,
  };
}

export const mongooseCouponRepository: CouponRepository = {
  async findAll() {
    const docs = await CouponModel.find().sort({ createdAt: -1 }).lean();
    return docs.map(mapCouponDoc);
  },

  async findByCode(code) {
    const doc = await CouponModel.findOne({ code: code.toUpperCase() }).lean();
    return doc ? mapCouponDoc(doc) : null;
  },

  async create(input) {
    const doc = await CouponModel.create({
      ...input,
      code: input.code.toUpperCase(),
      startsAt: input.startsAt ? new Date(input.startsAt) : undefined,
      expiresAt: input.expiresAt ? new Date(input.expiresAt) : undefined,
      usedCount: 0,
    });
    return mapCouponDoc(doc.toObject());
  },

  async updateByCode(code, patch) {
    const update: Record<string, unknown> = { ...patch };
    if (patch.startsAt) update.startsAt = new Date(patch.startsAt);
    if (patch.expiresAt) update.expiresAt = new Date(patch.expiresAt);
    const doc = await CouponModel.findOneAndUpdate(
      { code: code.toUpperCase() },
      { $set: update },
      { new: true, runValidators: true },
    ).lean();
    return doc ? mapCouponDoc(doc) : null;
  },

  async incrementUsage(code) {
    const doc = await CouponModel.findOneAndUpdate(
      {
        code: code.toUpperCase(),
        $or: [
          { usageLimit: { $exists: false } },
          { usageLimit: null },
          { $expr: { $lt: ['$usedCount', '$usageLimit'] } },
        ],
      },
      { $inc: { usedCount: 1 } },
      { new: true },
    ).lean();
    return doc ? mapCouponDoc(doc) : null;
  },
};
