import { z } from 'zod';
import { addressSchema, discountTypeSchema, orderStatusSchema } from './commerce.js';
import { noScriptTagString } from './common.js';

export const cartAddItemSchema = z.object({
  productId: z.string().trim().min(1),
  variantId: z.string().trim().min(1).optional(),
  quantity: z.number().int().min(1).max(50),
});

export const cartUpdateItemSchema = z.object({
  quantity: z.number().int().min(1).max(50),
});

export const cartApplyCouponSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .transform((v) => v.toUpperCase()),
});

export const wishlistItemInputSchema = z.object({
  productId: z.string().trim().min(1),
  variantId: z.string().trim().min(1).optional(),
});

const couponBaseObjectSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[a-zA-Z0-9_-]+$/, 'Coupon code must be alphanumeric, hyphen, or underscore')
    .transform((v) => v.toUpperCase()),
  type: discountTypeSchema,
  value: z.number().positive(),
  minOrderMinor: z.number().int().min(0).optional(),
  maxDiscountMinor: z.number().int().min(0).optional(),
  startsAt: z.string().datetime().optional(),
  expiresAt: z.string().datetime().optional(),
  usageLimit: z.number().int().positive().optional(),
  active: z.boolean().default(true),
});

export const couponCreateInputSchema = couponBaseObjectSchema.superRefine((coupon, ctx) => {
  if (coupon.type === 'percentage' && coupon.value > 100) {
    ctx.addIssue({
      code: 'custom',
      path: ['value'],
      message: 'Percentage discount cannot exceed 100',
    });
  }
  if (coupon.startsAt && coupon.expiresAt && coupon.expiresAt <= coupon.startsAt) {
    ctx.addIssue({
      code: 'custom',
      path: ['expiresAt'],
      message: 'expiresAt must be after startsAt',
    });
  }
});

export const couponUpdateInputSchema = couponBaseObjectSchema
  .omit({ code: true })
  .partial()
  .superRefine((patch, ctx) => {
    if (Object.keys(patch).length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: [],
        message: 'At least one coupon field must be provided for update',
      });
      return;
    }
    if (patch.type === 'percentage' && patch.value !== undefined && patch.value > 100) {
      ctx.addIssue({
        code: 'custom',
        path: ['value'],
        message: 'Percentage discount cannot exceed 100',
      });
    }
    if (patch.startsAt && patch.expiresAt && patch.expiresAt <= patch.startsAt) {
      ctx.addIssue({
        code: 'custom',
        path: ['expiresAt'],
        message: 'expiresAt must be after startsAt',
      });
    }
  });

export const checkoutPlaceOrderSchema = z.object({
  shippingAddress: addressSchema,
  billingAddress: addressSchema.optional(),
  paymentProvider: z.enum(['razorpay', 'mock', 'cod']),
  couponCode: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .transform((v) => v.toUpperCase())
    .optional(),
  notes: noScriptTagString(500).optional(),
  shippingFeeMinor: z.number().int().min(0).optional(),
});

export const orderStatusUpdateInputSchema = z.object({
  status: orderStatusSchema,
  reason: noScriptTagString(240).optional(),
});

export const mockPaymentSimulateSchema = z.object({
  outcome: z.enum(['success', 'failure']),
  failureReason: noScriptTagString(240).optional(),
});

export const shippingRateQuerySchema = z.object({
  postalCode: z.string().trim().min(3).max(16),
  subtotalMinor: z.coerce.number().int().min(0).default(0),
});
