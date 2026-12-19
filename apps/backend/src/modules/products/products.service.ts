import { validateVariantCombinations } from '@platform/product-engine';
import type {
  CategoryAttributeDefinition,
  PaginatedResult,
  ProductPublicationStatus,
  ProductStatus,
  ProductVariant,
  StoreConfig,
} from '@platform/shared-types';
import { buildAttributeSchema } from '@platform/validation';
import { AppError } from '../../errors/app-error.js';
import type { CategoryRepository } from '../categories/categories.repository.js';
import type { InventoryRepository } from '../inventory/inventory.repository.js';
import type { ProductEntity, ProductListFilter, ProductRepository } from './products.repository.js';

export type PublicProductDTO = Omit<ProductEntity, 'variants'> & {
  variants: Array<Omit<ProductVariant, 'reservedStock'>>;
};

export function toPublicProductDTO(product: ProductEntity): PublicProductDTO {
  return {
    ...product,
    variants: product.variants
      .filter((v) => v.active)
      .map(({ reservedStock: _hidden, ...publicVariant }) => publicVariant),
  };
}

export interface ProductServiceDeps {
  productsRepo: ProductRepository;
  categoriesRepo: CategoryRepository;
  storeConfig: Pick<StoreConfig, 'attributeDefinitions'>;
  inventoryRepo?: Pick<InventoryRepository, 'findBySku' | 'ensureSku'>;
}

export function createProductService(deps: ProductServiceDeps) {
  const attrMap = new Map<string, CategoryAttributeDefinition>(
    deps.storeConfig.attributeDefinitions.map((def) => [def.key, def]),
  );

  function validateCategoryAttributes(
    categoryAttributeKeys: readonly string[],
    attributes: Record<string, unknown>,
  ) {
    const definitions = categoryAttributeKeys
      .map((key) => attrMap.get(key))
      .filter((def): def is CategoryAttributeDefinition => Boolean(def));

    const schema = buildAttributeSchema(definitions);
    const parsed = schema.safeParse(attributes);
    if (!parsed.success) {
      throw AppError.badRequest(
        'Product attributes do not match category attribute definitions',
        parsed.error.issues.map((issue) => ({
          field: `attributes.${issue.path.join('.')}`,
          code: issue.code,
          message: issue.message,
        })),
      );
    }
  }

  async function assertUniqueSkus(skus: readonly string[], excludeProductId?: string) {
    const localSeen = new Set<string>();
    for (const sku of skus) {
      if (localSeen.has(sku)) {
        throw AppError.conflict(`Duplicate SKU "${sku}"`);
      }
      localSeen.add(sku);

      const owner = await deps.productsRepo.findBySku(sku);
      if (owner && owner.id !== excludeProductId) {
        throw AppError.conflict(`SKU "${sku}" is already assigned to another product`);
      }

      if (deps.inventoryRepo && !excludeProductId) {
        const existingInv = await deps.inventoryRepo.findBySku(sku);
        if (existingInv) {
          throw AppError.conflict(`SKU "${sku}" already has an inventory record`);
        }
      }
    }
  }

  async function initializeSkuInventories(product: ProductEntity) {
    if (!deps.inventoryRepo) return;

    const skuEntries = [
      { sku: product.sku, productId: product.id },
      ...product.variants.map((v) => ({ sku: v.sku, productId: product.id, variantId: v.id })),
    ];

    for (const entry of skuEntries) {
      await deps.inventoryRepo.ensureSku(entry);
    }
  }

  return {
    async listPublicProducts(
      filter: ProductListFilter,
    ): Promise<PaginatedResult<PublicProductDTO>> {
      const result = await deps.productsRepo.findMany({
        ...filter,
        publicationStatus: 'published',
        status: 'active',
      });
      return {
        items: result.items.map(toPublicProductDTO),
        pagination: result.pagination,
      };
    },

    async listAdminProducts(filter: ProductListFilter): Promise<PaginatedResult<ProductEntity>> {
      return deps.productsRepo.findMany(filter);
    },

    async getPublicProductBySlug(slug: string): Promise<PublicProductDTO> {
      const product = await deps.productsRepo.findBySlug(slug);
      if (!product || product.publicationStatus !== 'published' || product.status !== 'active') {
        throw AppError.notFound(`Product "${slug}" not found`);
      }
      return toPublicProductDTO(product);
    },

    async getAdminProductById(id: string): Promise<ProductEntity> {
      const product = await deps.productsRepo.findById(id);
      if (!product) {
        throw AppError.notFound(`Product "${id}" not found`);
      }
      return product;
    },

    async createProduct(
      input: Omit<ProductEntity, 'id' | 'createdAt' | 'updatedAt'>,
    ): Promise<ProductEntity> {
      const existingSlug = await deps.productsRepo.findBySlug(input.slug);
      if (existingSlug) {
        throw AppError.conflict(`Product slug "${input.slug}" already exists`);
      }

      const category = await deps.categoriesRepo.findById(input.categoryId);
      if (!category) {
        throw AppError.badRequest(`Category "${input.categoryId}" does not exist`);
      }
      if (category.slug !== input.categorySlug.toLowerCase()) {
        throw AppError.badRequest(
          `categorySlug "${input.categorySlug}" does not match category "${category.slug}"`,
        );
      }

      validateCategoryAttributes(category.attributeKeys, input.attributes);

      if (input.variants.length > 0) {
        const comboCheck = validateVariantCombinations(input.variants);
        if (!comboCheck.valid) {
          throw AppError.badRequest(comboCheck.errors.join('; '));
        }
      }

      await assertUniqueSkus([input.sku, ...input.variants.map((v) => v.sku)]);

      const created = await deps.productsRepo.create({
        ...input,
        slug: input.slug.toLowerCase(),
        categorySlug: category.slug,
      });

      try {
        await initializeSkuInventories(created);
      } catch (err) {
        // Prevent orphaned product without initialized SKU inventory records
        if (deps.productsRepo.deleteById) {
          await deps.productsRepo.deleteById(created.id).catch(() => {});
        }
        throw err;
      }

      return created;
    },

    async updateProduct(
      id: string,
      patch: Partial<Omit<ProductEntity, 'id' | 'createdAt' | 'updatedAt'>>,
    ): Promise<ProductEntity> {
      const current = await deps.productsRepo.findById(id);
      if (!current) {
        throw AppError.notFound(`Product "${id}" not found`);
      }

      if (patch.slug && patch.slug !== current.slug) {
        const slugOwner = await deps.productsRepo.findBySlug(patch.slug);
        if (slugOwner && slugOwner.id !== id) {
          throw AppError.conflict(`Product slug "${patch.slug}" already exists`);
        }
      }

      const targetCategoryId = patch.categoryId ?? current.categoryId;
      const category = await deps.categoriesRepo.findById(targetCategoryId);
      if (!category) {
        throw AppError.badRequest(`Category "${targetCategoryId}" does not exist`);
      }
      if (patch.categorySlug && patch.categorySlug.toLowerCase() !== category.slug) {
        throw AppError.badRequest(
          `categorySlug "${patch.categorySlug}" does not match category "${category.slug}"`,
        );
      }

      const nextAttributes = patch.attributes ?? current.attributes;
      validateCategoryAttributes(category.attributeKeys, nextAttributes);

      const nextVariants = patch.variants ?? current.variants;
      if (nextVariants.length > 0) {
        const comboCheck = validateVariantCombinations(nextVariants);
        if (!comboCheck.valid) {
          throw AppError.badRequest(comboCheck.errors.join('; '));
        }
      }

      const nextSku = patch.sku ?? current.sku;
      await assertUniqueSkus([nextSku, ...nextVariants.map((v) => v.sku)], id);

      const updated = await deps.productsRepo.update(id, {
        ...patch,
        categorySlug: category.slug,
      });
      if (!updated) {
        throw AppError.notFound(`Product "${id}" not found`);
      }

      // Only ensure missing inventory records for newly added SKUs — never reset existing balances
      if (deps.inventoryRepo) {
        await initializeSkuInventories(updated);
      }

      return updated;
    },

    async updateProductStatus(
      id: string,
      patch: { status?: ProductStatus; publicationStatus?: ProductPublicationStatus },
    ): Promise<ProductEntity> {
      const current = await deps.productsRepo.findById(id);
      if (!current) {
        throw AppError.notFound(`Product "${id}" not found`);
      }
      const updated = await deps.productsRepo.update(id, patch);
      if (!updated) {
        throw AppError.notFound(`Product "${id}" not found`);
      }
      return updated;
    },
  };
}

export type ProductService = ReturnType<typeof createProductService>;
