import { Types } from 'mongoose';
import type {
  PaginatedResult,
  Product,
  ProductPublicationStatus,
  ProductStatus,
} from '@platform/shared-types';
import { ProductModel } from '../../db/models/product.model.js';

export interface ProductEntity extends Product {
  publicationStatus: ProductPublicationStatus;
}

export interface ProductListFilter {
  search?: string;
  categorySlug?: string;
  brandId?: string;
  status?: ProductStatus;
  publicationStatus?: ProductPublicationStatus;
  minPriceMinor?: number;
  maxPriceMinor?: number;
  inStockOnly?: boolean;
  sort: 'featured' | 'newest' | 'price-asc' | 'price-desc' | 'rating-desc';
  page: number;
  limit: number;
}

export interface ProductRepository {
  findMany(filter: ProductListFilter): Promise<PaginatedResult<ProductEntity>>;
  findById(id: string): Promise<ProductEntity | null>;
  findBySlug(slug: string): Promise<ProductEntity | null>;
  findBySku(sku: string): Promise<ProductEntity | null>;
  create(input: Omit<ProductEntity, 'id' | 'createdAt' | 'updatedAt'>): Promise<ProductEntity>;
  update(
    id: string,
    patch: Partial<Omit<ProductEntity, 'id' | 'createdAt' | 'updatedAt'>>,
  ): Promise<ProductEntity | null>;
  deleteById?(id: string): Promise<boolean>;
}

function mapProductDoc(doc: {
  _id: unknown;
  name: string;
  slug: string;
  description: string;
  shortDescription?: string;
  brandId: string;
  brandName?: string;
  categoryId: string;
  categorySlug: string;
  sku: string;
  basePrice: ProductEntity['basePrice'];
  compareAtPrice?: ProductEntity['compareAtPrice'];
  discountPercent?: number;
  images: ProductEntity['images'];
  variants: ProductEntity['variants'];
  stock: number;
  attributes: ProductEntity['attributes'];
  tags: string[];
  status: ProductStatus;
  publicationStatus: ProductPublicationStatus;
  ratingAverage?: number;
  ratingCount?: number;
  seo?: ProductEntity['seo'];
  createdAt?: Date;
  updatedAt?: Date;
}): ProductEntity {
  return {
    id: String(doc._id),
    name: doc.name,
    slug: doc.slug,
    description: doc.description,
    ...(doc.shortDescription !== undefined ? { shortDescription: doc.shortDescription } : {}),
    brandId: doc.brandId,
    ...(doc.brandName !== undefined ? { brandName: doc.brandName } : {}),
    categoryId: doc.categoryId,
    categorySlug: doc.categorySlug,
    sku: doc.sku,
    basePrice: doc.basePrice,
    ...(doc.compareAtPrice ? { compareAtPrice: doc.compareAtPrice } : {}),
    ...(doc.discountPercent !== undefined ? { discountPercent: doc.discountPercent } : {}),
    images: doc.images ?? [],
    variants: doc.variants ?? [],
    stock: doc.stock,
    attributes: doc.attributes ?? {},
    tags: doc.tags ?? [],
    status: doc.status,
    publicationStatus: doc.publicationStatus,
    ...(doc.ratingAverage !== undefined ? { ratingAverage: doc.ratingAverage } : {}),
    ...(doc.ratingCount !== undefined ? { ratingCount: doc.ratingCount } : {}),
    ...(doc.seo ? { seo: doc.seo } : {}),
    ...(doc.createdAt ? { createdAt: doc.createdAt.toISOString() } : {}),
    ...(doc.updatedAt ? { updatedAt: doc.updatedAt.toISOString() } : {}),
  };
}

export const mongooseProductRepository: ProductRepository = {
  async findMany(filter) {
    const query: Record<string, unknown> = {};
    if (filter.categorySlug) query.categorySlug = filter.categorySlug.toLowerCase();
    if (filter.brandId) query.brandId = filter.brandId;
    if (filter.status) query.status = filter.status;
    if (filter.publicationStatus) query.publicationStatus = filter.publicationStatus;
    if (filter.inStockOnly) query.stock = { $gt: 0 };
    if (filter.minPriceMinor !== undefined || filter.maxPriceMinor !== undefined) {
      const priceCond: Record<string, number> = {};
      if (filter.minPriceMinor !== undefined) priceCond.$gte = filter.minPriceMinor;
      if (filter.maxPriceMinor !== undefined) priceCond.$lte = filter.maxPriceMinor;
      query['basePrice.amountMinor'] = priceCond;
    }
    if (filter.search) {
      query.$text = { $search: filter.search };
    }

    const sortMap: Record<ProductListFilter['sort'], Record<string, 1 | -1>> = {
      featured: { createdAt: -1 },
      newest: { createdAt: -1 },
      'price-asc': { 'basePrice.amountMinor': 1 },
      'price-desc': { 'basePrice.amountMinor': -1 },
      'rating-desc': { ratingAverage: -1, createdAt: -1 },
    };

    const skip = (filter.page - 1) * filter.limit;
    const [docs, totalItems] = await Promise.all([
      ProductModel.find(query).sort(sortMap[filter.sort]).skip(skip).limit(filter.limit).lean(),
      ProductModel.countDocuments(query),
    ]);

    const totalPages = Math.max(1, Math.ceil(totalItems / filter.limit));
    return {
      items: docs.map(mapProductDoc),
      pagination: {
        page: filter.page,
        limit: filter.limit,
        totalItems,
        totalPages,
        hasNextPage: filter.page < totalPages,
        hasPrevPage: filter.page > 1,
      },
    };
  },

  async findById(id) {
    if (!Types.ObjectId.isValid(id)) return null;
    const doc = await ProductModel.findById(id).lean();
    return doc ? mapProductDoc(doc) : null;
  },

  async findBySlug(slug) {
    const doc = await ProductModel.findOne({ slug: slug.toLowerCase() }).lean();
    return doc ? mapProductDoc(doc) : null;
  },

  async findBySku(sku) {
    const doc = await ProductModel.findOne({
      $or: [{ sku }, { 'variants.sku': sku }],
    }).lean();
    return doc ? mapProductDoc(doc) : null;
  },

  async create(input) {
    const doc = await ProductModel.create(input);
    return mapProductDoc(doc.toObject());
  },

  async update(id, patch) {
    if (!Types.ObjectId.isValid(id)) return null;
    const doc = await ProductModel.findByIdAndUpdate(
      id,
      { $set: patch },
      { new: true, runValidators: true },
    ).lean();
    return doc ? mapProductDoc(doc) : null;
  },

  async deleteById(id) {
    if (!Types.ObjectId.isValid(id)) return false;
    const res = await ProductModel.deleteOne({ _id: id });
    return res.deletedCount === 1;
  },
};
