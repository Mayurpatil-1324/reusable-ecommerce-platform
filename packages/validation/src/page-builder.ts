import { z } from 'zod';
import { imageAssetSchema, noScriptTagString, safeHrefSchema } from './common.js';

export const pageSectionTypeSchema = z.enum([
  'hero-banner',
  'promo-banner',
  'category-grid',
  'featured-products',
  'trending-products',
  'best-sellers',
  'new-arrivals',
  'collections',
  'testimonials',
  'newsletter',
  'brand-showcase',
  'editorial',
  'custom-promo',
]);

export const pageSectionLayoutVariantSchema = z.enum([
  'default',
  'split',
  'centered',
  'full-bleed',
  'grid',
  'carousel',
  'minimal',
]);

const ctaSchema = z.object({
  label: noScriptTagString(80, 1),
  href: safeHrefSchema,
});

export const heroSectionContentSchema = z.object({
  eyebrow: noScriptTagString(80).optional(),
  heading: noScriptTagString(140, 1),
  body: noScriptTagString(320).optional(),
  image: imageAssetSchema,
  primaryCta: ctaSchema,
  secondaryCta: ctaSchema.optional(),
});

export const promoBannerContentSchema = z.object({
  badge: noScriptTagString(40).optional(),
  heading: noScriptTagString(120, 1),
  body: noScriptTagString(260).optional(),
  cta: ctaSchema.optional(),
  image: imageAssetSchema.optional(),
});

export const categoryGridContentSchema = z.object({
  categorySlugs: z.array(z.string().trim().min(1)).min(1).max(12),
  columns: z.union([z.literal(2), z.literal(3), z.literal(4), z.literal(6)]).default(3),
});

export const productRailContentSchema = z.object({
  categorySlug: z.string().trim().min(1).optional(),
  productTags: z.array(z.string().trim().min(1)).max(10).optional(),
  maxItems: z.number().int().min(1).max(24).default(8),
  viewAllCta: ctaSchema.optional(),
});

export const collectionsContentSchema = z.object({
  items: z
    .array(
      z.object({
        slug: z.string().trim().min(1),
        title: noScriptTagString(100, 1),
        description: noScriptTagString(220).optional(),
        image: imageAssetSchema,
        href: safeHrefSchema,
      }),
    )
    .min(1)
    .max(12),
});

export const testimonialsContentSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        authorName: noScriptTagString(80, 1),
        quote: noScriptTagString(400, 1),
        rating: z.number().int().min(1).max(5).optional(),
        verifiedPurchase: z.boolean().optional(),
      }),
    )
    .min(1)
    .max(12),
});

export const newsletterContentSchema = z.object({
  placeholder: noScriptTagString(80).default('Enter your email address'),
  buttonLabel: noScriptTagString(40).default('Subscribe'),
  disclaimer: noScriptTagString(200).optional(),
});

export const brandShowcaseContentSchema = z.object({
  brands: z
    .array(
      z.object({
        name: noScriptTagString(80, 1),
        logo: imageAssetSchema,
        href: safeHrefSchema.optional(),
      }),
    )
    .min(1)
    .max(20),
});

export const editorialContentSchema = z.object({
  eyebrow: noScriptTagString(80).optional(),
  paragraphs: z.array(noScriptTagString(800, 1)).min(1).max(8),
  image: imageAssetSchema.optional(),
  cta: ctaSchema.optional(),
});

export const sectionContentSchemas = {
  'hero-banner': heroSectionContentSchema,
  'promo-banner': promoBannerContentSchema,
  'category-grid': categoryGridContentSchema,
  'featured-products': productRailContentSchema,
  'trending-products': productRailContentSchema,
  'best-sellers': productRailContentSchema,
  'new-arrivals': productRailContentSchema,
  collections: collectionsContentSchema,
  testimonials: testimonialsContentSchema,
  newsletter: newsletterContentSchema,
  'brand-showcase': brandShowcaseContentSchema,
  editorial: editorialContentSchema,
  'custom-promo': promoBannerContentSchema,
} as const;

const DISALLOWED_CONTENT_KEYS = new Set(['__proto__', 'constructor', 'prototype', 'html', 'rawHtml', 'script', 'javascript']);

function hasDisallowedContentKey(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some(hasDisallowedContentKey);
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (DISALLOWED_CONTENT_KEYS.has(k)) return true;
    if (hasDisallowedContentKey(v)) return true;
  }
  return false;
}

export const pageSectionConfigSchema = z
  .object({
    id: z.string().trim().min(1).max(80).regex(/^[a-z0-9-]+$/i, 'Section id must be alphanumeric/hyphen'),
    type: pageSectionTypeSchema,
    visible: z.boolean(),
    order: z.number().int().min(0),
    variant: pageSectionLayoutVariantSchema.optional(),
    title: noScriptTagString(140).optional(),
    subtitle: noScriptTagString(260).optional(),
    content: z.record(z.string(), z.unknown()),
  })
  .superRefine((section, ctx) => {
    if (hasDisallowedContentKey(section.content)) {
      ctx.addIssue({
        code: 'custom',
        path: ['content'],
        message: 'Raw HTML, script, or prototype keys are forbidden in page section content',
      });
      return;
    }

    const contentSchema = sectionContentSchemas[section.type];
    const parsed = contentSchema.safeParse(section.content);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        ctx.addIssue({
          code: 'custom',
          path: ['content', ...issue.path],
          message: issue.message,
        });
      }
    }
  });

export type ValidatedPageSectionConfig = z.infer<typeof pageSectionConfigSchema>;
