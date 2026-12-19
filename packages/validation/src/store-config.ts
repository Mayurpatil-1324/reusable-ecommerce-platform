import { z } from 'zod';
import {
  currencyCodeSchema,
  imageAssetSchema,
  localeCodeSchema,
  noScriptTagString,
  safeHrefSchema,
  safeHttpUrlSchema,
  seoMetadataSchema,
  slugSchema,
} from './common.js';
import { pageSectionConfigSchema } from './page-builder.js';
import { themeConfigSchema } from './theme.js';

export const businessTypeSchema = z.enum([
  'cosmetics',
  'fashion',
  'footwear',
  'electronics',
  'lifestyle',
  'general',
]);

export const featureFlagKeySchema = z.enum([
  'wishlist',
  'reviews',
  'coupons',
  'productComparison',
  'recentlyViewed',
  'backInStockAlerts',
  'priceDropAlerts',
  'loyalty',
  'referrals',
  'giftCards',
  'newsletter',
  'supportTickets',
  'beautyAI',
  'skinAnalysis',
  'hairAnalysis',
  'beautyRoutines',
  'ingredientChecker',
  'shadeFinder',
  'virtualTryOn',
  'sizeGuide',
  'fitGuide',
  'outfitRecommendations',
]);

export const featureFlagsSchema = z.partialRecord(featureFlagKeySchema, z.boolean());

export const attributeOptionSchema = z.object({
  value: z.string().trim().min(1).max(80),
  label: noScriptTagString(80, 1),
});

export const categoryAttributeTypeSchema = z.enum([
  'text',
  'textarea',
  'number',
  'boolean',
  'select',
  'multiselect',
  'list',
]);

export const categoryAttributeDefinitionSchema = z
  .object({
    key: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .regex(/^[a-z][a-zA-Z0-9_]*$/, 'Attribute key must be camelCase or snake_case starting with lowercase letter'),
    label: noScriptTagString(80, 1),
    type: categoryAttributeTypeSchema,
    required: z.boolean().optional(),
    filterable: z.boolean().optional(),
    variantAxis: z.boolean().optional(),
    unit: noScriptTagString(20).optional(),
    description: noScriptTagString(240).optional(),
    options: z.array(attributeOptionSchema).optional(),
  })
  .superRefine((attr, ctx) => {
    if ((attr.type === 'select' || attr.type === 'multiselect') && (!attr.options || attr.options.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['options'],
        message: `Attribute "${attr.key}" of type "${attr.type}" must define at least one option`,
      });
    }
  });

export const categoryConfigSchema = z.object({
  slug: slugSchema,
  name: noScriptTagString(80, 1),
  description: noScriptTagString(240).optional(),
  image: imageAssetSchema.optional(),
  visible: z.boolean(),
  order: z.number().int().min(0),
  parentSlug: slugSchema.optional(),
  attributeKeys: z.array(z.string().trim().min(1)).max(40),
});

interface NavItemShape {
  label: string;
  href: string;
  children?: NavItemShape[];
}

export const navItemSchema: z.ZodType<NavItemShape> = z.lazy(() =>
  z.object({
    label: noScriptTagString(60, 1),
    href: safeHrefSchema,
    children: z.array(navItemSchema).max(12).optional(),
  }),
);

export const footerColumnSchema = z.object({
  heading: noScriptTagString(60, 1),
  links: z
    .array(
      z.object({
        label: noScriptTagString(60, 1),
        href: safeHrefSchema,
      }),
    )
    .min(1)
    .max(12),
});

export const socialLinkSchema = z.object({
  platform: z.enum(['instagram', 'facebook', 'youtube', 'x', 'pinterest', 'linkedin', 'tiktok']),
  url: safeHttpUrlSchema,
  label: noScriptTagString(60).optional(),
});

export const contactInfoSchema = z.object({
  email: z.string().trim().email(),
  phone: z.string().trim().min(5).max(30).optional(),
  address: noScriptTagString(260).optional(),
  supportHours: noScriptTagString(120).optional(),
});

export const storeIntegrationRefsSchema = z.object({
  paymentProviders: z.array(z.enum(['razorpay', 'mock', 'cod'])).min(1),
  shippingProvider: z.enum(['mock', 'shiprocket', 'delhivery', 'manual']),
  mediaProvider: z.literal('cloudinary'),
});

export const productDisplayConfigSchema = z.object({
  productsPerPage: z.number().int().min(4).max(96).default(12),
  showRatings: z.boolean().default(true),
  showDiscountBadge: z.boolean().default(true),
  showQuickAdd: z.boolean().default(true),
  showStockIndicator: z.boolean().default(true),
  defaultSort: z.enum(['featured', 'newest', 'price-asc', 'price-desc', 'rating-desc']).default('featured'),
});

const SECRET_KEY_PATTERN =
  /(secret|password|private_?key|api_?key|mongo(db)?_?uri|access_?token|refresh_?token|webhook_?secret)/i;

function findSecretLikeKey(value: unknown, trail = ''): string | null {
  if (!value || typeof value !== 'object') return null;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const hit = findSecretLikeKey(value[i], `${trail}[${i}]`);
      if (hit) return hit;
    }
    return null;
  }
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    const nextTrail = trail ? `${trail}.${k}` : k;
    if (SECRET_KEY_PATTERN.test(k)) return nextTrail;
    const hit = findSecretLikeKey(v, nextTrail);
    if (hit) return hit;
  }
  return null;
}

export const storeConfigSchema = z
  .object({
    schemaVersion: z.number().int().min(1),
    storeId: z
      .string()
      .trim()
      .min(3)
      .max(64)
      .regex(/^[a-z0-9-]+$/, 'storeId must be lowercase alphanumeric with hyphens'),
    storeName: noScriptTagString(100, 1),
    businessType: businessTypeSchema,
    branding: z.object({
      tagline: noScriptTagString(160).optional(),
      logo: imageAssetSchema,
      logoDark: imageAssetSchema.optional(),
      faviconUrl: safeHrefSchema.optional(),
    }),
    theme: themeConfigSchema,
    currency: currencyCodeSchema,
    locale: localeCodeSchema,
    supportedLocales: z.array(localeCodeSchema).min(1),
    navigation: z.object({
      header: z.array(navItemSchema).min(1).max(12),
      footer: z.array(footerColumnSchema).max(6),
    }),
    homepageSections: z.array(pageSectionConfigSchema).min(1),
    productDisplay: productDisplayConfigSchema,
    categories: z.array(categoryConfigSchema).min(1),
    attributeDefinitions: z.array(categoryAttributeDefinitionSchema),
    features: featureFlagsSchema,
    integrations: storeIntegrationRefsSchema,
    seo: seoMetadataSchema,
    contact: contactInfoSchema,
    socialLinks: z.array(socialLinkSchema).max(10),
  })
  .superRefine((cfg, ctx) => {
    // Reject duplicate attribute keys
    const attrKeys = new Set<string>();
    for (const [idx, attr] of cfg.attributeDefinitions.entries()) {
      if (attrKeys.has(attr.key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['attributeDefinitions', idx, 'key'],
          message: `Duplicate attribute key "${attr.key}"`,
        });
      }
      attrKeys.add(attr.key);
    }

    // Reject duplicate category slugs and unknown attribute references
    const catSlugs = new Set<string>();
    for (const [idx, cat] of cfg.categories.entries()) {
      if (catSlugs.has(cat.slug)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['categories', idx, 'slug'],
          message: `Duplicate category slug "${cat.slug}"`,
        });
      }
      catSlugs.add(cat.slug);

      for (const [kIdx, key] of cat.attributeKeys.entries()) {
        if (!attrKeys.has(key)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['categories', idx, 'attributeKeys', kIdx],
            message: `Category "${cat.slug}" references unknown attribute "${key}"`,
          });
        }
      }
    }

    // Reject parentSlug referencing non-existent category
    for (const [idx, cat] of cfg.categories.entries()) {
      if (cat.parentSlug && !catSlugs.has(cat.parentSlug)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['categories', idx, 'parentSlug'],
          message: `Category "${cat.slug}" references unknown parentSlug "${cat.parentSlug}"`,
        });
      }
    }

    // Reject duplicate homepage section IDs
    const sectionIds = new Set<string>();
    for (const [idx, sec] of cfg.homepageSections.entries()) {
      if (sectionIds.has(sec.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['homepageSections', idx, 'id'],
          message: `Duplicate homepage section id "${sec.id}"`,
        });
      }
      sectionIds.add(sec.id);
    }

    // Ensure locale is included in supportedLocales
    if (!cfg.supportedLocales.includes(cfg.locale)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['supportedLocales'],
        message: `Default locale "${cfg.locale}" must be listed in supportedLocales`,
      });
    }
  });

export type ValidatedStoreConfig = z.infer<typeof storeConfigSchema>;

export function validateStoreConfig(raw: unknown) {
  const secretHit = findSecretLikeKey(raw);
  if (secretHit) {
    return {
      success: false as const,
      error: new z.ZodError([
        {
          code: z.ZodIssueCode.custom,
          path: secretHit.split('.'),
          message: `Secret-like key "${secretHit}" is forbidden in public store configuration`,
        },
      ]),
    };
  }
  return storeConfigSchema.safeParse(raw);
}
