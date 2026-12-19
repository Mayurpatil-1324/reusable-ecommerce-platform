import { describe, expect, it } from 'vitest';
import type { Category } from '@platform/shared-types';
import {
  buildCategoryTree,
  validateCategoryHierarchy,
  validateVariantCombinations,
  wouldCreateCategoryCycle,
} from './index.js';

const mkCat = (id: string, slug: string, order: number, parentId?: string): Category => ({
  id,
  slug,
  name: slug,
  order,
  parentId,
  attributeKeys: [],
  active: true,
});

describe('Phase 4 category hierarchy and variant combination rules', () => {
  it('builds a sorted tree for valid parent-child categories', () => {
    const categories = [
      mkCat('c1', 'skin-care', 2),
      mkCat('c2', 'serums', 1, 'c1'),
      mkCat('c3', 'cleansers', 0, 'c1'),
      mkCat('c4', 'hair-care', 0),
    ];
    expect(validateCategoryHierarchy(categories).valid).toBe(true);
    const tree = buildCategoryTree(categories);
    expect(tree.map((n) => n.slug)).toEqual(['hair-care', 'skin-care']);
    expect(tree[1]?.children.map((n) => n.slug)).toEqual(['cleansers', 'serums']);
  });

  it('detects self-parenting, missing parents, and circular hierarchies', () => {
    const selfLoop = [mkCat('a', 'cat-a', 0, 'a')];
    expect(validateCategoryHierarchy(selfLoop).valid).toBe(false);

    const missingParent = [mkCat('a', 'cat-a', 0, 'missing')];
    expect(validateCategoryHierarchy(missingParent).valid).toBe(false);

    const cycle = [mkCat('a', 'cat-a', 0, 'b'), mkCat('b', 'cat-b', 1, 'a')];
    expect(validateCategoryHierarchy(cycle).valid).toBe(false);
    expect(() => buildCategoryTree(cycle)).toThrow(/Circular category hierarchy/);

    const linear = [mkCat('a', 'a', 0), mkCat('b', 'b', 1, 'a'), mkCat('c', 'c', 2, 'b')];
    expect(wouldCreateCategoryCycle(linear, 'a', 'c')).toBe(true);
    expect(wouldCreateCategoryCycle(linear, 'c', 'a')).toBe(false);
  });

  it('rejects duplicate variant SKUs and duplicate option combinations', () => {
    expect(
      validateVariantCombinations([
        { sku: 'SKU-30', optionValues: { volume: '30ml', shade: 'Rose' } },
        { sku: 'SKU-50', optionValues: { volume: '50ml', shade: 'Rose' } },
      ]).valid,
    ).toBe(true);

    const dupCombo = validateVariantCombinations([
      { sku: 'SKU-1', optionValues: { shade: 'Rose', volume: '30ml' } },
      { sku: 'SKU-2', optionValues: { volume: '30ML', shade: 'rose' } },
    ]);
    expect(dupCombo.valid).toBe(false);
    expect(dupCombo.errors[0]).toMatch(/Duplicate variant option combination/);
  });
});
