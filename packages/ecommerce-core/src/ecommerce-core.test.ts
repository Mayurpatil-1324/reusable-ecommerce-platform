import { describe, expect, it } from 'vitest';
import type { CartItem, CouponRule } from '@platform/shared-types';
import {
  addMoney,
  assertOrderTransition,
  calculateCartPricing,
  canFulfillQuantity,
  canTransitionOrderStatus,
  createMoney,
  evaluateCoupon,
  formatMoney,
  getEnabledFeatures,
  getSellableQuantity,
  isFeatureEnabled,
  isLowStock,
  isTerminalOrderStatus,
  subtractMoney,
} from './index.js';

const sampleItems: CartItem[] = [
  {
    id: 'ci1',
    productId: 'p1',
    sku: 'SKU-1',
    name: 'Serum',
    quantity: 2,
    unitPrice: { amountMinor: 100000, currency: 'INR' },
    availableStock: 10,
  },
];

describe('@platform/ecommerce-core', () => {
  it('handles integer minor-unit money operations safely', () => {
    const a = createMoney(150000, 'INR');
    const b = createMoney(50000, 'INR');
    expect(addMoney(a, b)).toEqual({ amountMinor: 200000, currency: 'INR' });
    expect(subtractMoney(b, a)).toEqual({ amountMinor: 0, currency: 'INR' });
    expect(formatMoney(a, 'en-IN')).toContain('1,500.00');
    expect(() => addMoney(a, createMoney(100, 'USD'))).toThrow(/Currency mismatch/);
  });

  it('evaluates coupons and calculates cart pricing', () => {
    const coupon: CouponRule = {
      code: 'LUXE20',
      type: 'percentage',
      value: 20,
      minOrderMinor: 100000,
      maxDiscountMinor: 30000,
      startsAt: '2026-01-01T00:00:00.000Z',
      expiresAt: '2027-01-01T00:00:00.000Z',
      active: true,
    };

    expect(evaluateCoupon(200000, coupon, '2026-06-01T00:00:00.000Z')).toEqual({
      applicable: true,
      discountMinor: 30000,
    });
    expect(evaluateCoupon(200000, coupon, '2028-01-01T00:00:00.000Z').applicable).toBe(false);

    const pricing = calculateCartPricing({
      items: sampleItems,
      currency: 'INR',
      coupon,
      shippingFeeMinor: 9900,
      taxRatePercent: 18,
      nowIso: '2026-06-01T00:00:00.000Z',
    });

    // subtotal 200000 - discount 30000 = 170000; tax 18% = 30600; shipping = 9900 => 210500
    expect(pricing.subtotal.amountMinor).toBe(200000);
    expect(pricing.discount.amountMinor).toBe(30000);
    expect(pricing.tax.amountMinor).toBe(30600);
    expect(pricing.shipping.amountMinor).toBe(9900);
    expect(pricing.total.amountMinor).toBe(210500);
    expect(pricing.appliedCouponCode).toBe('LUXE20');
  });

  it('computes inventory sellability and low stock', () => {
    const inv = { onHand: 10, reserved: 7, lowStockThreshold: 3 };
    expect(getSellableQuantity(inv)).toBe(3);
    expect(canFulfillQuantity(inv, 3)).toBe(true);
    expect(canFulfillQuantity(inv, 4)).toBe(false);
    expect(isLowStock(inv)).toBe(true);
  });

  it('enforces valid order lifecycle transitions', () => {
    expect(canTransitionOrderStatus('pending', 'confirmed')).toBe(true);
    expect(canTransitionOrderStatus('pending', 'delivered')).toBe(false);
    expect(() => assertOrderTransition('pending', 'delivered')).toThrow(/Invalid order status/);
    expect(isTerminalOrderStatus('refunded')).toBe(true);
    expect(isTerminalOrderStatus('delivered')).toBe(false);
  });

  it('checks feature flags consistently', () => {
    const flags = { wishlist: true, beautyAI: false, reviews: true };
    expect(isFeatureEnabled(flags, 'wishlist')).toBe(true);
    expect(isFeatureEnabled(flags, 'beautyAI')).toBe(false);
    expect(isFeatureEnabled(flags, 'sizeGuide')).toBe(false);
    expect(getEnabledFeatures(flags)).toEqual(['wishlist', 'reviews']);
  });
});
