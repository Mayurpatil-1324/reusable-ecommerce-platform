import type {
  Money,
  Product,
  ProductImage,
  ProductVariant,
} from '@platform/shared-types';

export function getVariantAvailableStock(variant: Pick<ProductVariant, 'stock' | 'reservedStock'>): number {
  const reserved = variant.reservedStock ?? 0;
  return Math.max(0, variant.stock - reserved);
}

export function findVariantByOptions(
  product: Pick<Product, 'variants'>,
  selectedOptions: Record<string, string>,
): ProductVariant | undefined {
  const selectedEntries = Object.entries(selectedOptions);
  if (selectedEntries.length === 0) {
    return product.variants.find((v) => v.active && v.isDefault) ?? product.variants.find((v) => v.active);
  }

  return product.variants.find(
    (variant) =>
      variant.active &&
      selectedEntries.every(([key, value]) => variant.optionValues[key] === value),
  );
}

export function getEffectivePrice(
  product: Pick<Product, 'basePrice' | 'discountPercent'>,
  variant?: Pick<ProductVariant, 'price'>,
): Money {
  if (variant) {
    return variant.price;
  }

  const discount = product.discountPercent ?? 0;
  if (discount <= 0) return product.basePrice;

  const discountedMinor = Math.round(product.basePrice.amountMinor * (1 - discount / 100));
  return {
    amountMinor: Math.max(0, discountedMinor),
    currency: product.basePrice.currency,
  };
}

export function getDiscountPercentage(price: Money, compareAtPrice?: Money): number {
  if (!compareAtPrice || compareAtPrice.currency !== price.currency) return 0;
  if (compareAtPrice.amountMinor <= price.amountMinor || compareAtPrice.amountMinor <= 0) return 0;

  return Math.round(
    ((compareAtPrice.amountMinor - price.amountMinor) / compareAtPrice.amountMinor) * 100,
  );
}

export function getPrimaryImage(
  product: Pick<Product, 'images'>,
  variant?: Pick<ProductVariant, 'images'>,
): ProductImage | undefined {
  const pool = variant && variant.images.length > 0 ? variant.images : product.images;
  if (pool.length === 0) return undefined;

  return pool.find((img) => img.isPrimary) ?? [...pool].sort((a, b) => a.order - b.order)[0];
}

export function getPriceRange(product: Pick<Product, 'basePrice' | 'discountPercent' | 'variants'>): {
  min: Money;
  max: Money;
} {
  const activeVariants = product.variants.filter((v) => v.active);
  if (activeVariants.length === 0) {
    const price = getEffectivePrice(product);
    return { min: price, max: price };
  }

  const currency = product.basePrice.currency;
  const amounts = activeVariants.map((v) => v.price.amountMinor);
  return {
    min: { amountMinor: Math.min(...amounts), currency },
    max: { amountMinor: Math.max(...amounts), currency },
  };
}

export function validateVariantCombinations(
  variants: readonly Pick<ProductVariant, 'sku' | 'optionValues'>[],
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const seenSkus = new Set<string>();
  const seenCombos = new Map<string, string>();

  for (const variant of variants) {
    if (seenSkus.has(variant.sku)) {
      errors.push(`Duplicate variant SKU "${variant.sku}"`);
    }
    seenSkus.add(variant.sku);

    const entries = Object.entries(variant.optionValues).sort(([a], [b]) => a.localeCompare(b));
    if (entries.length > 0) {
      const signature = entries.map(([k, v]) => `${k}=${v.toLowerCase()}`).join('|');
      const existingSku = seenCombos.get(signature);
      if (existingSku) {
        errors.push(
          `Duplicate variant option combination (${signature}) shared by SKUs "${existingSku}" and "${variant.sku}"`,
        );
      } else {
        seenCombos.set(signature, variant.sku);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}
