import { z } from 'zod';

const UNSAFE_SCHEME_PATTERN = /^(javascript|data|vbscript):/i;

/**
 * Accepts relative app paths ("/shop") or safe http/https URLs.
 * Rejects javascript:, data:, and vbscript: URLs.
 */
export const safeHrefSchema = z
  .string()
  .trim()
  .min(1, 'URL/path cannot be empty')
  .refine((val) => !UNSAFE_SCHEME_PATTERN.test(val), 'Unsafe URL scheme is not allowed')
  .refine(
    (val) => val.startsWith('/') || val.startsWith('#') || /^https?:\/\//i.test(val),
    'URL must be an absolute http(s) URL, relative path starting with "/", or anchor "#"',
  );

export const safeHttpUrlSchema = z
  .string()
  .trim()
  .url('Must be a valid URL')
  .refine((val) => /^https?:\/\//i.test(val), 'URL must use http or https protocol');

export const slugSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Must be lowercase kebab-case');

export const currencyCodeSchema = z.enum(['INR', 'USD', 'EUR', 'GBP', 'AED']);

export const localeCodeSchema = z
  .string()
  .trim()
  .regex(/^[a-z]{2}(?:-[A-Z]{2})?$/, 'Expected BCP 47 locale such as "en" or "en-IN"');

export const moneySchema = z.object({
  amountMinor: z.number().int().min(0, 'Amount cannot be negative'),
  currency: currencyCodeSchema,
});

export const imageAssetSchema = z.object({
  id: z.string().trim().min(1).optional(),
  url: safeHrefSchema,
  alt: z.string().trim().min(1, 'Image alt text is required for accessibility').max(200),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  publicId: z.string().trim().min(1).optional(),
});

export const seoMetadataSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().min(1).max(320),
  keywords: z.array(z.string().trim().min(1).max(60)).max(25).optional(),
  canonicalUrl: safeHttpUrlSchema.optional(),
  ogImage: imageAssetSchema.optional(),
  noIndex: z.boolean().optional(),
});

export const paginationParamsSchema = z.object({
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(24),
});

export const noScriptTagString = (maxLen = 500, minLen = 0) =>
  z
    .string()
    .trim()
    .min(minLen, minLen > 0 ? 'Field cannot be empty' : undefined)
    .max(maxLen)
    .refine(
      (val) => !/<\s*script\b/i.test(val) && !/\bon[a-z]+\s*=/i.test(val),
      'Inline scripts or event handlers are not allowed in configuration strings',
    );
