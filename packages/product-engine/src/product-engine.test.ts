import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Product, StoreConfig } from '@platform/shared-types';
import {
  findVariantByOptions,
  getCategoryAttributeDefinitions,
  getDiscountPercentage,
  getEffectivePrice,
  getFilterableAttributes,
  getPriceRange,
  getPrimaryImage,
  getVariantAvailableStock,
  getVariantAxisAttributes,
  validateProductForCategory,
} from './index.js';

const cosmeticsConfig = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'store-configs/cosmetics/store.config.json'), 'utf8'),
) as StoreConfig;

const sampleProduct: Product = {
  id: 'p1',
  name: 'Botanical Essence Cream',
  slug: 'botanical-essence-cream',
  description: 'Daily moisturizing cream.',
  brandId: 'b1',
  categoryId: 'c1',
  categorySlug: 'skin-care',
  sku: 'BEC-001',
  basePrice: { amountMinor: 180000, currency: 'INR' },
  discountPercent: 10,
  images: [
    { url: '/img/b.jpg', alt: 'Back', order: 1 },
    { url: '/img/a.jpg', alt: 'Front', order: 0, isPrimary: true },
  ],
  variants: [
    {
      id: 'v1',
      sku: 'BEC-30',
      name: '30ml',
      optionValues: { volume: '30ml' },
      price: { amountMinor: 180000, currency: 'INR' },
      compareAtPrice: { amountMinor: 200000, currency: 'INR' },
      stock: 10,
      reservedStock: 3,
      images: [],
      isDefault: true,
      active: true,
    },
    {
      id: 'v2',
      sku: 'BEC-50',
      name: '50ml',
      optionValues: { volume: '50ml' },
      price: { amountMinor: 270000, currency: 'INR' },
      stock: 5,
      reservedStock: 0,
      images: [{ url: '/img/50ml.jpg', alt: '50ml jar', order: 0 }],
      active: true,
    },
  ],
  stock: 15,
  attributes: {
    skinType: ['dry', 'normal'],
    volume: '30ml',
  },
  tags: ['cream'],
  status: 'active',
};

describe('@platform/product-engine', () => {
  it('resolves category, filterable, and variant-axis attributes from store config', () => {
    const skinAttrs = getCategoryAttributeDefinitions(cosmeticsConfig, 'skin-care');
    expect(skinAttrs.length).toBeGreaterThan(0);
    expect(getFilterableAttributes(skinAttrs).map((a) => a.key)).toContain('skinType');
    expect(getVariantAxisAttributes(skinAttrs).map((a) => a.key)).toContain('volume');
  });

  it('validates product against configured category schema', () => {
    expect(validateProductForCategory(sampleProduct, cosmeticsConfig, 'skin-care').success).toBe(true);
    expect(validateProductForCategory(sampleProduct, cosmeticsConfig, 'missing-cat').success).toBe(false);
  });

  it('computes variant lookup, stock, price range, discount, and primary image', () => {
    const v2 = findVariantByOptions(sampleProduct, { volume: '50ml' });
    expect(v2?.sku).toBe('BEC-50');
    expect(getPrimaryImage(sampleProduct, v2)?.url).toBe('/img/50ml.jpg');
    expect(getPrimaryImage(sampleProduct)?.url).toBe('/img/a.jpg');

    expect(getVariantAvailableStock(sampleProduct.variants[0]!)).toBe(7);
    expect(getEffectivePrice(sampleProduct).amountMinor).toBe(162000);
    expect(getEffectivePrice(sampleProduct, v2).amountMinor).toBe(270000);
    expect(
      getDiscountPercentage(
        sampleProduct.variants[0]!.price,
        sampleProduct.variants[0]!.compareAtPrice,
      ),
    ).toBe(10);
    expect(getPriceRange(sampleProduct)).toEqual({
      min: { amountMinor: 180000, currency: 'INR' },
      max: { amountMinor: 270000, currency: 'INR' },
    });
  });
});
