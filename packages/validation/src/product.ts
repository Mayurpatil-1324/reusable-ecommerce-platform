import { z } from 'zod';
import type { CategoryAttributeDefinition } from '@platform/shared-types';
import { imageAssetSchema, moneySchema, seoMetadataSchema, slugSchema } from './common.js';

export const productStatusSchema = z.enum(['draft', 'active', 'archived', 'out_of_stock']);

export const attributeValueSchema = z.union([
  z.string(),
  z.number().finite(),
  z.boolean(),
  z.array(z.string()),
]);

export const productImageSchema = imageAssetSchema.extend({
  isPrimary: z.boolean().optional(),
  order: z.number().int().min(0),
});

export const productVariantSchema = z
  .object({
    id: z.string().trim().min(1),
    sku: z.string().trim().min(2).max(64),
    name: z.string().trim().min(1).max(120),
    optionValues: z.record(z.string().trim().min(1), z.string().trim().min(1)),
    price: moneySchema,
    compareAtPrice: moneySchema.optional(),
    stock: z.number().int().min(0),
    reservedStock: z.number().int().min(0).default(0),
    images: z.array(productImageSchema),
    isDefault: z.boolean().optional(),
    active: z.boolean().default(true),
  })
  .superRefine((variant, ctx) => {
    if (variant.compareAtPrice) {
      if (variant.compareAtPrice.currency !== variant.price.currency) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['compareAtPrice', 'currency'],
          message: 'compareAtPrice currency must match variant price currency',
        });
      }
      if (variant.compareAtPrice.amountMinor < variant.price.amountMinor) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['compareAtPrice', 'amountMinor'],
          message: 'compareAtPrice must be greater than or equal to price',
        });
      }
    }
    if (variant.reservedStock > variant.stock) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reservedStock'],
        message: 'reservedStock cannot exceed total stock',
      });
    }
  });

export const productSchema = z
  .object({
    id: z.string().trim().min(1),
    name: z.string().trim().min(1).max(180),
    slug: slugSchema,
    description: z.string().trim().min(1).max(5000),
    shortDescription: z.string().trim().max(320).optional(),
    brandId: z.string().trim().min(1),
    brandName: z.string().trim().max(100).optional(),
    categoryId: z.string().trim().min(1),
    categorySlug: slugSchema,
    sku: z.string().trim().min(2).max(64),
    basePrice: moneySchema,
    discountPercent: z.number().min(0).max(95).optional(),
    images: z.array(productImageSchema).min(1),
    variants: z.array(productVariantSchema),
    stock: z.number().int().min(0),
    attributes: z.record(z.string().trim().min(1), attributeValueSchema),
    tags: z.array(z.string().trim().min(1).max(60)).max(50),
    status: productStatusSchema,
    ratingAverage: z.number().min(0).max(5).optional(),
    ratingCount: z.number().int().min(0).optional(),
    seo: seoMetadataSchema.optional(),
    createdAt: z.string().datetime().optional(),
    updatedAt: z.string().datetime().optional(),
  })
  .superRefine((product, ctx) => {
    const skus = new Set<string>();
    for (const [idx, variant] of product.variants.entries()) {
      if (skus.has(variant.sku)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['variants', idx, 'sku'],
          message: `Duplicate variant SKU "${variant.sku}"`,
        });
      }
      skus.add(variant.sku);
      if (variant.price.currency !== product.basePrice.currency) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['variants', idx, 'price', 'currency'],
          message: `Variant currency must match product basePrice currency (${product.basePrice.currency})`,
        });
      }
    }
  });

/**
 * Builds a runtime Zod schema for category-specific product attributes
 * from store configuration definitions.
 */
export function buildAttributeSchema(definitions: readonly CategoryAttributeDefinition[]) {
  const shape: Record<string, z.ZodTypeAny> = {};

  for (const def of definitions) {
    let field: z.ZodTypeAny;
    switch (def.type) {
      case 'text':
      case 'textarea':
        field = z.string().trim().min(1);
        break;
      case 'number':
        field = z.number().finite();
        break;
      case 'boolean':
        field = z.boolean();
        break;
      case 'select': {
        const allowed = new Set((def.options ?? []).map((o) => o.value));
        field = z
          .string()
          .trim()
          .refine((val) => allowed.has(val), `Invalid option for "${def.key}"`);
        break;
      }
      case 'multiselect': {
        const allowed = new Set((def.options ?? []).map((o) => o.value));
        field = z
          .array(z.string().trim().min(1))
          .min(1)
          .refine((vals) => vals.every((v) => allowed.has(v)), `Invalid option(s) for "${def.key}"`);
        break;
      }
      case 'list':
        field = z.array(z.string().trim().min(1)).min(1);
        break;
    }

    shape[def.key] = def.required ? field : field.optional();
  }

  return z.object(shape).strict();
}

export function validateProductWithCategoryAttributes(
  rawProduct: unknown,
  attributeDefinitions: readonly CategoryAttributeDefinition[],
) {
  const baseResult = productSchema.safeParse(rawProduct);
  if (!baseResult.success) return baseResult;

  const attrSchema = buildAttributeSchema(attributeDefinitions);
  const attrResult = attrSchema.safeParse(baseResult.data.attributes);
  if (!attrResult.success) {
    return {
      success: false as const,
      error: new z.ZodError(
        attrResult.error.issues.map((issue) => ({
          code: 'custom',
          path: ['attributes', ...issue.path],
          message: issue.message,
        })),
      ),
    };
  }

  return baseResult;
}

export type ValidatedProduct = z.infer<typeof productSchema>;
export type ValidatedProductVariant = z.infer<typeof productVariantSchema>;
