export {
  getCategoryAttributeDefinitions,
  getFilterableAttributes,
  getVariantAxisAttributes,
  validateProductForCategory,
} from './attributes.js';
export {
  validateCategoryHierarchy,
  wouldCreateCategoryCycle,
  buildCategoryTree,
} from './categories.js';
export type { CategoryHierarchyValidationResult } from './categories.js';
export {
  getVariantAvailableStock,
  findVariantByOptions,
  getEffectivePrice,
  getDiscountPercentage,
  getPrimaryImage,
  getPriceRange,
  validateVariantCombinations,
} from './variants.js';
