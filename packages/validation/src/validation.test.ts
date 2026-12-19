import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildAttributeSchema,
  couponRuleSchema,
  pageSectionConfigSchema,
  productSchema,
  validateProductWithCategoryAttributes,
  validateStoreConfig,
} from './index.js';

const cosmeticsConfigPath = path.resolve(process.cwd(), 'store-configs/cosmetics/store.config.json');
const cosmeticsConfig = JSON.parse(fs.readFileSync(cosmeticsConfigPath, 'utf8'));

describe('validateStoreConfig', () => {
  it('accepts the cosmetics store configuration', () => {
    const result = validateStoreConfig(cosmeticsConfig);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.businessType).toBe('cosmetics');
      expect(result.data.categories.map((c) => c.slug)).toEqual([
        'hair-care',
        'face-care',
        'skin-care',
        'body-care',
        'makeup',
        'beauty-essentials',
      ]);
    }
  });

  it('rejects secret-like keys in public store configuration', () => {
    const bad = {
      ...cosmeticsConfig,
      integrations: {
        ...cosmeticsConfig.integrations,
        razorpaySecret: 'shh-never-here',
      },
    };
    const result = validateStoreConfig(bad);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toMatch(/Secret-like key/i);
    }
  });

  it('rejects unknown attribute references inside categories', () => {
    const bad = structuredClone(cosmeticsConfig);
    bad.categories[0].attributeKeys.push('nonExistentAttribute');
    const result = validateStoreConfig(bad);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((i) => i.message.includes('unknown attribute'))).toBe(true);
    }
  });

  it('rejects duplicate category slugs and duplicate section IDs', () => {
    const bad = structuredClone(cosmeticsConfig);
    bad.categories[1].slug = bad.categories[0].slug;
    bad.homepageSections[1].id = bad.homepageSections[0].id;
    const result = validateStoreConfig(bad);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((i) => i.message.includes('Duplicate category slug'))).toBe(true);
      expect(result.error.issues.some((i) => i.message.includes('Duplicate homepage section id'))).toBe(true);
    }
  });

  it('rejects unsafe javascript: URLs and script tags', () => {
    const badSection = {
      id: 'evil-hero',
      type: 'hero-banner',
      visible: true,
      order: 0,
      content: {
        heading: '<script>alert(1)</script>',
        image: { url: '/hero.jpg', alt: 'Hero' },
        primaryCta: { label: 'Click', href: 'javascript:alert(1)' },
      },
    };
    const result = pageSectionConfigSchema.safeParse(badSection);
    expect(result.success).toBe(false);
  });

  it('rejects default locale missing from supportedLocales', () => {
    const bad = { ...cosmeticsConfig, locale: 'fr-FR' };
    const result = validateStoreConfig(bad);
    expect(result.success).toBe(false);
  });
});

describe('product and dynamic attribute validation', () => {
  const baseProduct = {
    id: 'prod-1',
    name: 'Hydrating Facial Serum',
    slug: 'hydrating-facial-serum',
    description: 'Lightweight daily hydrating serum.',
    brandId: 'brand-1',
    categoryId: 'cat-skin',
    categorySlug: 'skin-care',
    sku: 'HFS-BASE',
    basePrice: { amountMinor: 249900, currency: 'INR' as const },
    images: [{ url: '/images/serum.jpg', alt: 'Hydrating Facial Serum', order: 0, isPrimary: true }],
    variants: [
      {
        id: 'var-30',
        sku: 'HFS-30ML',
        name: '30 ml',
        optionValues: { volume: '30ml' },
        price: { amountMinor: 249900, currency: 'INR' as const },
        compareAtPrice: { amountMinor: 299900, currency: 'INR' as const },
        stock: 20,
        reservedStock: 2,
        images: [],
        isDefault: true,
        active: true,
      },
    ],
    stock: 20,
    attributes: {
      skinType: ['normal', 'dry'],
      volume: '30ml',
    },
    tags: ['serum', 'hydrating'],
    status: 'active' as const,
  };

  it('validates a cosmetics product and rejects invalid select options', () => {
    const skinDefs = cosmeticsConfig.attributeDefinitions.filter((a: { key: string }) =>
      ['skinType', 'volume'].includes(a.key),
    );
    expect(validateProductWithCategoryAttributes(baseProduct, skinDefs).success).toBe(true);

    const invalidAttrProduct = {
      ...baseProduct,
      attributes: { skinType: ['alien-skin'], volume: '30ml' },
    };
    expect(validateProductWithCategoryAttributes(invalidAttrProduct, skinDefs).success).toBe(false);
  });

  it('supports a clothing product schema using the same generic product model', () => {
    const clothingDefs = [
      {
        key: 'size',
        label: 'Size',
        type: 'select' as const,
        required: true,
        options: [
          { value: 'S', label: 'Small' },
          { value: 'M', label: 'Medium' },
        ],
      },
      { key: 'fabric', label: 'Fabric', type: 'text' as const, required: true },
    ];
    const clothingProduct = {
      ...baseProduct,
      id: 'prod-tee',
      name: 'Cotton Crew Tee',
      slug: 'cotton-crew-tee',
      categorySlug: 't-shirts',
      attributes: { size: 'M', fabric: '100% Cotton' },
    };
    expect(validateProductWithCategoryAttributes(clothingProduct, clothingDefs).success).toBe(true);
    expect(buildAttributeSchema(clothingDefs).safeParse({ size: 'M' }).success).toBe(false);
  });

  it('rejects duplicate variant SKUs and mismatched currencies', () => {
    const bad = {
      ...baseProduct,
      variants: [
        baseProduct.variants[0],
        {
          ...baseProduct.variants[0],
          id: 'var-dup',
          price: { amountMinor: 2499, currency: 'USD' as const },
        },
      ],
    };
    const result = productSchema.safeParse(bad);
    expect(result.success).toBe(false);
  });
});

describe('couponRuleSchema', () => {
  it('rejects percentage over 100 and invalid date ranges', () => {
    expect(
      couponRuleSchema.safeParse({
        code: 'savebig',
        type: 'percentage',
        value: 150,
        active: true,
      }).success,
    ).toBe(false);

    expect(
      couponRuleSchema.safeParse({
        code: 'expired',
        type: 'fixed',
        value: 5000,
        startsAt: '2026-05-10T00:00:00.000Z',
        expiresAt: '2026-05-01T00:00:00.000Z',
        active: true,
      }).success,
    ).toBe(false);
  });
});
