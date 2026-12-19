import { z } from 'zod';
import { imageAssetSchema, moneySchema, noScriptTagString, seoMetadataSchema, slugSchema } from './common.js';
import { attributeValueSchema, productImageSchema, productStatusSchema, productVariantSchema } from './product.js';

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
] as const;

export const DEFAULT_MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MiB

export const imageMetadataValidationSchema = imageAssetSchema.extend({
  mimeType: z.enum(ALLOWED_IMAGE_MIME_TYPES),
  sizeBytes: z.number().int().positive().max(DEFAULT_MAX_IMAGE_SIZE_BYTES),
  folder: z
    .string()
    .trim()
    .max(120)
    .regex(/^[a-zA-Z0-9/_-]+$/, 'Invalid folder path')
    .optional(),
});

export const productPublicationStatusSchema = z.enum(['draft', 'published', 'archived']);

export const categoryCreateInputSchema = z.object({
  slug: slugSchema,
  name: noScriptTagString(100, 1),
  description: noScriptTagString(500).optional(),
  parentId: z.string().trim().min(1).optional(),
  image: imageAssetSchema.optional(),
  attributeKeys: z.array(z.string().trim().min(1).max(64)).max(40).default([]),
  seo: seoMetadataSchema.optional(),
  order: z.number().int().min(0).default(0),
  active: z.boolean().default(true),
});

export const categoryUpdateInputSchema = categoryCreateInputSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  'At least one category field must be provided for update',
);

const productBaseObjectSchema = z.object({
  name: noScriptTagString(180, 1),
  slug: slugSchema,
  description: noScriptTagString(5000, 1),
  shortDescription: noScriptTagString(320).optional(),
  brandId: z.string().trim().min(1),
  brandName: noScriptTagString(100).optional(),
  categoryId: z.string().trim().min(1),
  categorySlug: slugSchema,
  sku: z.string().trim().min(2).max(64),
  basePrice: moneySchema,
  compareAtPrice: moneySchema.optional(),
  discountPercent: z.number().min(0).max(95).optional(),
  images: z.array(productImageSchema).default([]),
  variants: z.array(productVariantSchema).default([]),
  stock: z.number().int().min(0).default(0),
  attributes: z.record(z.string().trim().min(1), attributeValueSchema).default({}),
  tags: z.array(z.string().trim().min(1).max(60)).max(50).default([]),
  status: productStatusSchema.default('draft'),
  publicationStatus: productPublicationStatusSchema.default('draft'),
  seo: seoMetadataSchema.optional(),
});

export const productCreateInputSchema = productBaseObjectSchema.superRefine((product, ctx) => {
  if (product.compareAtPrice) {
    if (product.compareAtPrice.currency !== product.basePrice.currency) {
      ctx.addIssue({
        code: 'custom',
        path: ['compareAtPrice', 'currency'],
        message: 'compareAtPrice currency must match basePrice currency',
      });
    }
    if (product.compareAtPrice.amountMinor < product.basePrice.amountMinor) {
      ctx.addIssue({
        code: 'custom',
        path: ['compareAtPrice', 'amountMinor'],
        message: 'compareAtPrice must be greater than or equal to basePrice',
      });
    }
  }

  const seenSkus = new Set<string>([product.sku]);
  for (const [idx, variant] of product.variants.entries()) {
    if (seenSkus.has(variant.sku)) {
      ctx.addIssue({
        code: 'custom',
        path: ['variants', idx, 'sku'],
        message: `Duplicate SKU "${variant.sku}" within product`,
      });
    }
    seenSkus.add(variant.sku);

    if (variant.price.currency !== product.basePrice.currency) {
      ctx.addIssue({
        code: 'custom',
        path: ['variants', idx, 'price', 'currency'],
        message: `Variant currency must match product basePrice currency (${product.basePrice.currency})`,
      });
    }
  }
});

export const productUpdateInputSchema = productBaseObjectSchema
  .partial()
  .superRefine((product, ctx) => {
    if (Object.keys(product).length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: [],
        message: 'At least one product field must be provided for update',
      });
      return;
    }

    if (product.compareAtPrice && product.basePrice) {
      if (product.compareAtPrice.currency !== product.basePrice.currency) {
        ctx.addIssue({
          code: 'custom',
          path: ['compareAtPrice', 'currency'],
          message: 'compareAtPrice currency must match basePrice currency',
        });
      }
      if (product.compareAtPrice.amountMinor < product.basePrice.amountMinor) {
        ctx.addIssue({
          code: 'custom',
          path: ['compareAtPrice', 'amountMinor'],
          message: 'compareAtPrice must be greater than or equal to basePrice',
        });
      }
    }

    if (product.variants) {
      const seenSkus = new Set<string>(product.sku ? [product.sku] : []);
      for (const [idx, variant] of product.variants.entries()) {
        if (seenSkus.has(variant.sku)) {
          ctx.addIssue({
            code: 'custom',
            path: ['variants', idx, 'sku'],
            message: `Duplicate SKU "${variant.sku}" within product`,
          });
        }
        seenSkus.add(variant.sku);

        if (product.basePrice && variant.price.currency !== product.basePrice.currency) {
          ctx.addIssue({
            code: 'custom',
            path: ['variants', idx, 'price', 'currency'],
            message: `Variant currency must match product basePrice currency (${product.basePrice.currency})`,
          });
        }
      }
    }
  });

export const productStatusUpdateSchema = z
  .object({
    status: productStatusSchema.optional(),
    publicationStatus: productPublicationStatusSchema.optional(),
  })
  .refine(
    (data) => data.status !== undefined || data.publicationStatus !== undefined,
    'Provide status or publicationStatus to update',
  );

export const productListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  categorySlug: slugSchema.optional(),
  brandId: z.string().trim().min(1).optional(),
  status: productStatusSchema.optional(),
  publicationStatus: productPublicationStatusSchema.optional(),
  minPriceMinor: z.coerce.number().int().min(0).optional(),
  maxPriceMinor: z.coerce.number().int().min(0).optional(),
  inStockOnly: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  sort: z.enum(['featured', 'newest', 'price-asc', 'price-desc', 'rating-desc']).default('featured'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24),
});

export const inventoryMovementTypeSchema = z.enum([
  'initial_stock',
  'restock',
  'manual_adjustment',
  'order_reservation',
  'reservation_release',
  'order_deduction',
  'return_restock',
  'damage_writeoff',
]);

export const inventoryAdjustSchema = z.object({
  sku: z.string().trim().min(2).max(64),
  productId: z.string().trim().min(1).optional(),
  variantId: z.string().trim().min(1).optional(),
  deltaOnHand: z.number().int().refine((v) => v !== 0, 'deltaOnHand cannot be zero'),
  type: z
    .enum(['initial_stock', 'restock', 'manual_adjustment', 'return_restock', 'damage_writeoff'])
    .default('manual_adjustment'),
  reason: noScriptTagString(240, 3),
  referenceId: z.string().trim().min(1).max(128).optional(),
  lowStockThreshold: z.number().int().min(0).optional(),
});

export const stockReserveSchema = z.object({
  sku: z.string().trim().min(2).max(64),
  quantity: z.number().int().min(1).max(10_000),
  orderId: z.string().trim().min(1).max(128),
  ttlMinutes: z.number().int().min(1).max(1440).default(15),
  reason: noScriptTagString(240).optional(),
});

export const stockReleaseSchema = z.object({
  reservationId: z.string().trim().min(1),
  reason: noScriptTagString(240, 3).default('Reservation released'),
});

export const stockCommitSchema = z.object({
  reservationId: z.string().trim().min(1),
  reason: noScriptTagString(240, 3).default('Payment confirmed — stock deducted'),
});

export const idParamSchema = z.object({
  id: z.string().trim().min(1).max(128),
});

export const slugParamSchema = z.object({
  slug: slugSchema,
});

export const skuParamSchema = z.object({
  sku: z.string().trim().min(2).max(64),
});
