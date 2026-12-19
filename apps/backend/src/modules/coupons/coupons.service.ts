import { evaluateCoupon } from '@platform/ecommerce-core';
import type { CouponRule } from '@platform/shared-types';
import { AppError } from '../../errors/app-error.js';
import type { CouponRepository, StoredCoupon } from './coupons.repository.js';

export interface CouponServiceDeps {
  couponsRepo: CouponRepository;
  now?: () => Date;
}

export function createCouponService(deps: CouponServiceDeps) {
  const now = deps.now ?? (() => new Date());

  return {
    async listCoupons(): Promise<StoredCoupon[]> {
      return deps.couponsRepo.findAll();
    },

    async createCoupon(input: Omit<CouponRule, 'usedCount'>): Promise<StoredCoupon> {
      const code = input.code.toUpperCase();
      const existing = await deps.couponsRepo.findByCode(code);
      if (existing) {
        throw AppError.conflict(`Coupon code "${code}" already exists`);
      }
      return deps.couponsRepo.create({ ...input, code });
    },

    async updateCoupon(
      code: string,
      patch: Partial<Omit<StoredCoupon, 'id' | 'code'>>,
    ): Promise<StoredCoupon> {
      const updated = await deps.couponsRepo.updateByCode(code, patch);
      if (!updated) {
        throw AppError.notFound(`Coupon "${code.toUpperCase()}" not found`);
      }
      return updated;
    },

    async resolveApplicableCoupon(code: string, subtotalMinor: number): Promise<StoredCoupon> {
      const coupon = await deps.couponsRepo.findByCode(code);
      if (!coupon) {
        throw AppError.notFound(`Coupon "${code.toUpperCase()}" not found`);
      }
      const evaluation = evaluateCoupon(subtotalMinor, coupon, now().toISOString());
      if (!evaluation.applicable) {
        throw AppError.badRequest(evaluation.reason ?? 'Coupon is not applicable');
      }
      return coupon;
    },
  };
}

export type CouponService = ReturnType<typeof createCouponService>;
