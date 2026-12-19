import { describe, expect, it } from 'vitest';
import * as sharedTypes from '../packages/shared-types/src/index.js';
import * as validation from '../packages/validation/src/index.js';
import * as themeEngine from '../packages/theme-engine/src/index.js';
import * as pageBuilder from '../packages/page-builder/src/index.js';
import * as ui from '../packages/ui/src/index.js';
import * as productEngine from '../packages/product-engine/src/index.js';
import * as ecommerceCore from '../packages/ecommerce-core/src/index.js';
import * as apiClient from '../packages/api-client/src/index.js';

describe('workspace package exports', () => {
  it('exports expected public entrypoints for all Phase 2 packages', () => {
    expect(sharedTypes).toBeDefined();
    expect(typeof validation.validateStoreConfig).toBe('function');
    expect(typeof validation.validateProductWithCategoryAttributes).toBe('function');
    expect(typeof themeEngine.resolveTheme).toBe('function');
    expect(typeof themeEngine.themeToCssVariables).toBe('function');
    expect(typeof pageBuilder.PageBuilderRenderer).toBe('function');
    expect(typeof pageBuilder.validatePageSections).toBe('function');
    expect(typeof ui.Button).toBe('function');
    expect(typeof ui.Input).toBe('function');
    expect(typeof ui.Badge).toBe('function');
    expect(typeof ui.Card).toBe('function');
    expect(typeof ui.Container).toBe('function');
    expect(typeof productEngine.getCategoryAttributeDefinitions).toBe('function');
    expect(typeof productEngine.findVariantByOptions).toBe('function');
    expect(typeof ecommerceCore.calculateCartPricing).toBe('function');
    expect(typeof ecommerceCore.canTransitionOrderStatus).toBe('function');
    expect(typeof apiClient.createApiClient).toBe('function');
    expect(typeof apiClient.ApiClientError).toBe('function');
  });
});
