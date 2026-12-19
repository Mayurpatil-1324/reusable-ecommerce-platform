import type { EntityId, ImageAsset, IsoDateString, Money, SeoMetadata } from './common.js';

export type ProductStatus = 'draft' | 'active' | 'archived' | 'out_of_stock';
export type ProductPublicationStatus = 'draft' | 'published' | 'archived';

export type AttributeValue = string | number | boolean | string[];

export type ProductAttributes = Record<string, AttributeValue>;

export interface ProductImage extends ImageAsset {
  isPrimary?: boolean;
  order: number;
}

export interface ProductVariant {
  id: EntityId;
  sku: string;
  name: string;
  optionValues: Record<string, string>;
  price: Money;
  compareAtPrice?: Money;
  stock: number;
  reservedStock?: number;
  images: ProductImage[];
  isDefault?: boolean;
  active: boolean;
}

export interface Category {
  id: EntityId;
  slug: string;
  name: string;
  description?: string;
  parentId?: EntityId;
  image?: ImageAsset;
  attributeKeys: string[];
  seo?: SeoMetadata;
  order: number;
  active: boolean;
  createdAt?: IsoDateString;
  updatedAt?: IsoDateString;
}

export interface CategoryNode extends Category {
  children: CategoryNode[];
}

export interface Brand {
  id: EntityId;
  slug: string;
  name: string;
  description?: string;
  logo?: ImageAsset;
  active: boolean;
}

export interface Product {
  id: EntityId;
  name: string;
  slug: string;
  description: string;
  shortDescription?: string;
  brandId: EntityId;
  brandName?: string;
  categoryId: EntityId;
  categorySlug: string;
  sku: string;
  basePrice: Money;
  compareAtPrice?: Money;
  discountPercent?: number;
  images: ProductImage[];
  variants: ProductVariant[];
  stock: number;
  attributes: ProductAttributes;
  tags: string[];
  status: ProductStatus;
  publicationStatus?: ProductPublicationStatus;
  ratingAverage?: number;
  ratingCount?: number;
  seo?: SeoMetadata;
  createdAt?: IsoDateString;
  updatedAt?: IsoDateString;
}

export type ProductSortOption =
  | 'featured'
  | 'newest'
  | 'price-asc'
  | 'price-desc'
  | 'rating-desc';

export interface ProductFilterQuery {
  search?: string;
  categorySlug?: string;
  brandIds?: EntityId[];
  minPriceMinor?: number;
  maxPriceMinor?: number;
  inStockOnly?: boolean;
  tags?: string[];
  attributes?: Record<string, string | string[] | boolean>;
  sort?: ProductSortOption;
  page?: number;
  limit?: number;
}

export type ImageStorageProviderKey = 'cloudinary' | 's3' | 'local' | 'unconfigured';

export interface ImageUploadRules {
  allowedMimeTypes: readonly string[];
  maxFileSizeBytes: number;
  maxWidthPx?: number;
  maxHeightPx?: number;
}

export interface StoredImageMetadata extends ImageAsset {
  provider: ImageStorageProviderKey;
  mimeType: string;
  sizeBytes: number;
  folder?: string;
}

export interface ImageStorageDeleteResult {
  deleted: boolean;
  publicId: string;
}

/**
 * Provider-independent image storage contract.
 * Concrete providers (e.g., Cloudinary) are implemented in later phases.
 */
export interface ImageStorageAdapter {
  readonly provider: ImageStorageProviderKey;
  validateMetadata(metadata: Omit<StoredImageMetadata, 'provider'>): { valid: boolean; reason?: string };
  getPublicUrl(publicId: string): string;
  deleteAsset(publicId: string): Promise<ImageStorageDeleteResult>;
}
