import { z } from 'zod';
import { imageAssetSchema, moneySchema } from './common.js';

export const addressSchema = z.object({
  id: z.string().trim().min(1),
  label: z.string().trim().max(40).optional(),
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(20),
  line1: z.string().trim().min(3).max(200),
  line2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  postalCode: z.string().trim().min(3).max(16),
  countryCode: z.string().trim().length(2).transform((v) => v.toUpperCase()),
  isDefaultShipping: z.boolean().optional(),
  isDefaultBilling: z.boolean().optional(),
});

export const cartItemSchema = z.object({
  id: z.string().trim().min(1),
  productId: z.string().trim().min(1),
  variantId: z.string().trim().min(1).optional(),
  sku: z.string().trim().min(2).max(64),
  name: z.string().trim().min(1).max(180),
  variantName: z.string().trim().max(120).optional(),
  quantity: z.number().int().min(1).max(99),
  unitPrice: moneySchema,
  compareAtUnitPrice: moneySchema.optional(),
  image: imageAssetSchema.optional(),
  availableStock: z.number().int().min(0),
});

export const discountTypeSchema = z.enum(['percentage', 'fixed']);

export const couponRuleSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(2)
      .max(40)
      .transform((v) => v.toUpperCase()),
    type: discountTypeSchema,
    value: z.number().positive(),
    minOrderMinor: z.number().int().min(0).optional(),
    maxDiscountMinor: z.number().int().min(0).optional(),
    startsAt: z.string().datetime().optional(),
    expiresAt: z.string().datetime().optional(),
    usageLimit: z.number().int().positive().optional(),
    usedCount: z.number().int().min(0).optional(),
    active: z.boolean(),
  })
  .superRefine((coupon, ctx) => {
    if (coupon.type === 'percentage' && coupon.value > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['value'],
        message: 'Percentage discount cannot exceed 100',
      });
    }
    if (coupon.startsAt && coupon.expiresAt && coupon.expiresAt <= coupon.startsAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['expiresAt'],
        message: 'expiresAt must be after startsAt',
      });
    }
  });

export const orderStatusSchema = z.enum([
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
]);

export const checkoutDraftSchema = z.object({
  cartId: z.string().trim().min(1),
  shippingAddress: addressSchema,
  billingAddress: addressSchema.optional(),
  paymentProvider: z.enum(['razorpay', 'mock', 'cod']),
  couponCode: z.string().trim().min(2).max(40).optional(),
  notes: z.string().trim().max(500).optional(),
  idempotencyKey: z.string().trim().min(8).max(128),
});
