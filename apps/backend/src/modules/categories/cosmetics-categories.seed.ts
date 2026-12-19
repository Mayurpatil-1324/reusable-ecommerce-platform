import type { StoreConfig } from '@platform/shared-types';
import type { CategoryService } from './categories.service.js';

/**
 * Idempotently initializes categories from store configuration (e.g. the 6 core Cosmetics categories).
 * Never invoked automatically on HTTP requests; run explicitly via CLI seed or controlled setup.
 */
export async function seedCategoriesFromStoreConfig(
  categoryService: CategoryService,
  storeConfig: Pick<StoreConfig, 'categories'>,
): Promise<{ created: string[]; skipped: string[] }> {
  const existing = await categoryService.listCategories({ includeInactive: true });
  const bySlug = new Map(existing.map((c) => [c.slug, c]));

  const created: string[] = [];
  const skipped: string[] = [];

  // Root categories first, then child categories
  const sorted = [...storeConfig.categories].sort((a, b) => {
    const aDepth = a.parentSlug ? 1 : 0;
    const bDepth = b.parentSlug ? 1 : 0;
    return aDepth - bDepth || a.order - b.order;
  });

  for (const cat of sorted) {
    if (bySlug.has(cat.slug)) {
      skipped.push(cat.slug);
      continue;
    }
    const parentId = cat.parentSlug ? bySlug.get(cat.parentSlug)?.id : undefined;
    const createdCat = await categoryService.createCategory({
      slug: cat.slug,
      name: cat.name,
      description: cat.description,
      parentId,
      image: cat.image,
      attributeKeys: cat.attributeKeys,
      order: cat.order,
      active: cat.visible,
    });
    bySlug.set(createdCat.slug, createdCat);
    created.push(createdCat.slug);
  }

  return { created, skipped };
}
