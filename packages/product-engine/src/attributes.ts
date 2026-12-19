import type {
  CategoryAttributeDefinition,
  StoreConfig,
} from '@platform/shared-types';
import { validateProductWithCategoryAttributes } from '@platform/validation';

export function getCategoryAttributeDefinitions(
  storeConfig: Pick<StoreConfig, 'categories' | 'attributeDefinitions'>,
  categorySlug: string,
): CategoryAttributeDefinition[] {
  const category = storeConfig.categories.find((c) => c.slug === categorySlug);
  if (!category) return [];

  const keySet = new Set(category.attributeKeys);
  return storeConfig.attributeDefinitions.filter((attr) => keySet.has(attr.key));
}

export function getFilterableAttributes(
  definitions: readonly CategoryAttributeDefinition[],
): CategoryAttributeDefinition[] {
  return definitions.filter((attr) => attr.filterable === true);
}

export function getVariantAxisAttributes(
  definitions: readonly CategoryAttributeDefinition[],
): CategoryAttributeDefinition[] {
  return definitions.filter((attr) => attr.variantAxis === true);
}

export function validateProductForCategory(
  rawProduct: unknown,
  storeConfig: Pick<StoreConfig, 'categories' | 'attributeDefinitions'>,
  categorySlug: string,
) {
  const categoryExists = storeConfig.categories.some((c) => c.slug === categorySlug);
  if (!categoryExists) {
    return {
      success: false as const,
      reason: `Unknown category "${categorySlug}" in store configuration`,
    };
  }

  const definitions = getCategoryAttributeDefinitions(storeConfig, categorySlug);
  const result = validateProductWithCategoryAttributes(rawProduct, definitions);
  if (!result.success) {
    return {
      success: false as const,
      reason: 'Product validation failed',
      error: result.error,
    };
  }

  return {
    success: true as const,
    data: result.data,
  };
}
