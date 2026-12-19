import { buildCategoryTree, wouldCreateCategoryCycle } from '@platform/product-engine';
import type { Category, CategoryNode, StoreConfig } from '@platform/shared-types';
import { AppError } from '../../errors/app-error.js';
import type { CategoryRepository } from './categories.repository.js';

export interface CreateCategoryInput {
  slug: string;
  name: string;
  description?: string;
  parentId?: string;
  image?: Category['image'];
  attributeKeys: string[];
  seo?: Category['seo'];
  order: number;
  active: boolean;
}

export type UpdateCategoryInput = Partial<CreateCategoryInput>;

export interface CategoryServiceDeps {
  categoriesRepo: CategoryRepository;
  storeConfig: Pick<StoreConfig, 'attributeDefinitions'>;
}

export function createCategoryService(deps: CategoryServiceDeps) {
  const knownAttributeKeys = new Set(deps.storeConfig.attributeDefinitions.map((a) => a.key));

  function assertAttributeKeysValid(keys: readonly string[]) {
    for (const key of keys) {
      if (!knownAttributeKeys.has(key)) {
        throw AppError.badRequest(
          `Unknown attribute key "${key}" — define it in store configuration first`,
        );
      }
    }
  }

  return {
    async listCategories(options: { includeInactive?: boolean } = {}): Promise<Category[]> {
      const all = await deps.categoriesRepo.findAll();
      const filtered = options.includeInactive ? all : all.filter((c) => c.active);
      return filtered.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
    },

    async getCategoryHierarchy(options: { includeInactive?: boolean } = {}): Promise<CategoryNode[]> {
      const categories = await this.listCategories(options);
      return buildCategoryTree(categories);
    },

    async createCategory(input: CreateCategoryInput): Promise<Category> {
      const existing = await deps.categoriesRepo.findBySlug(input.slug);
      if (existing) {
        throw AppError.conflict(`Category slug "${input.slug}" already exists`);
      }

      assertAttributeKeysValid(input.attributeKeys);

      if (input.parentId) {
        const parent = await deps.categoriesRepo.findById(input.parentId);
        if (!parent) {
          throw AppError.badRequest(`Parent category "${input.parentId}" does not exist`);
        }
      }

      return deps.categoriesRepo.create({
        ...input,
        slug: input.slug.toLowerCase(),
      });
    },

    async updateCategory(id: string, patch: UpdateCategoryInput): Promise<Category> {
      const current = await deps.categoriesRepo.findById(id);
      if (!current) {
        throw AppError.notFound(`Category "${id}" not found`);
      }

      if (patch.slug && patch.slug !== current.slug) {
        const slugOwner = await deps.categoriesRepo.findBySlug(patch.slug);
        if (slugOwner && slugOwner.id !== id) {
          throw AppError.conflict(`Category slug "${patch.slug}" already exists`);
        }
      }

      if (patch.attributeKeys) {
        assertAttributeKeysValid(patch.attributeKeys);
      }

      if (patch.parentId !== undefined && patch.parentId !== null && patch.parentId !== '') {
        if (patch.parentId === id) {
          throw AppError.badRequest('A category cannot be its own parent');
        }
        const parent = await deps.categoriesRepo.findById(patch.parentId);
        if (!parent) {
          throw AppError.badRequest(`Parent category "${patch.parentId}" does not exist`);
        }
        const all = await deps.categoriesRepo.findAll();
        if (wouldCreateCategoryCycle(all, id, patch.parentId)) {
          throw AppError.badRequest('Updating parentId would create a circular category hierarchy');
        }
      }

      const updated = await deps.categoriesRepo.update(id, patch);
      if (!updated) {
        throw AppError.notFound(`Category "${id}" not found`);
      }
      return updated;
    },
  };
}

export type CategoryService = ReturnType<typeof createCategoryService>;
