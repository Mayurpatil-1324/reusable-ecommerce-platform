import type {
  CartItem,
  CouponRule,
  CurrencyCode,
  PricingBreakdown,
} from '@platform/shared-types';
import { couponRuleSchema } from '@platform/validation';

export interface CouponEvaluationResult {
  applicable: boolean;
  discountMinor: number;
  reason?: string;
}

export function evaluateCoupon(
  subtotalMinor: number,
  coupon: CouponRule,
  nowIso: string = new Date().toISOString(),
): CouponEvaluationResult {
  const parsed = couponRuleSchema.safeParse(coupon);
  if (!parsed.success) {
    return { applicable: false, discountMinor: 0, reason: 'Invalid coupon configuration' };
  }

  const rule = parsed.data;
  if (!rule.active) {
    return { applicable: false, discountMinor: 0, reason: 'Coupon is inactive' };
  }
  if (rule.startsAt && nowIso < rule.startsAt) {
    return { applicable: false, discountMinor: 0, reason: 'Coupon is not active yet' };
  }
  if (rule.expiresAt && nowIso > rule.expiresAt) {
    return { applicable: false, discountMinor: 0, reason: 'Coupon has expired' };
  }
  if (rule.usageLimit !== undefined && (rule.usedCount ?? 0) >= rule.usageLimit) {
    return { applicable: false, discountMinor: 0, reason: 'Coupon usage limit reached' };
  }
  if (rule.minOrderMinor !== undefined && subtotalMinor < rule.minOrderMinor) {
    return { applicable: false, discountMinor: 0, reason: 'Minimum order amount not met' };
  }

  let rawDiscount =
    rule.type === 'percentage'
      ? Math.round((subtotalMinor * rule.value) / 100)
      : Math.round(rule.value);

  if (rule.maxDiscountMinor !== undefined) {
    rawDiscount = Math.min(rawDiscount, rule.maxDiscountMinor);
  }

  return {
    applicable: true,
    discountMinor: Math.max(0, Math.min(subtotalMinor, rawDiscount)),
  };
}

export interface CalculateCartPricingInput {
  items: readonly CartItem[];
  currency: CurrencyCode;
  coupon?: CouponRule;
  shippingFeeMinor?: number;
  taxRatePercent?: number;
  nowIso?: string;
}

export function calculateCartPricing(input: CalculateCartPricingInput): PricingBreakdown {
  const {
    items,
    currency,
    coupon,
    shippingFeeMinor = 0,
    taxRatePercent = 0,
    nowIso,
  } = input;

  let subtotalMinor = 0;
  let itemCount = 0;

  for (const item of items) {
    if (item.unitPrice.currency !== currency) {
      throw new Error(`Item "${item.sku}" currency (${item.unitPrice.currency}) does not match cart currency (${currency})`);
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      throw new RangeError(`Item "${item.sku}" quantity must be a positive integer`);
    }
    subtotalMinor += item.unitPrice.amountMinor * item.quantity;
    itemCount += item.quantity;
  }

  const couponResult = coupon ? evaluateCoupon(subtotalMinor, coupon, nowIso) : undefined;
  const discountMinor = couponResult?.applicable ? couponResult.discountMinor : 0;
  const discountedSubtotal = Math.max(0, subtotalMinor - discountMinor);
  const taxMinor = taxRatePercent > 0 ? Math.round((discountedSubtotal * taxRatePercent) / 100) : 0;
  const safeShippingMinor = itemCount > 0 ? Math.max(0, Math.round(shippingFeeMinor)) : 0;
  const totalMinor = discountedSubtotal + safeShippingMinor + taxMinor;

  return {
    currency,
    itemCount,
    subtotal: { amountMinor: subtotalMinor, currency },
    discount: { amountMinor: discountMinor, currency },
    shipping: { amountMinor: safeShippingMinor, currency },
    tax: { amountMinor: taxMinor, currency },
    total: { amountMinor: totalMinor, currency },
    appliedCouponCode: couponResult?.applicable ? coupon?.code.toUpperCase() : undefined,
  };
}
