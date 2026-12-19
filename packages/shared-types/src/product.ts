import type { EntityId, ImageAsset, IsoDateString, Money, SeoMetadata } from './common.js';

export type ProductStatus = 'draft' | 'active' | 'archived' | 'out_of_stock';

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
  order: number;
  active: boolean;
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
  discountPercent?: number;
  images: ProductImage[];
  variants: ProductVariant[];
  stock: number;
  attributes: ProductAttributes;
  tags: string[];
  status: ProductStatus;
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
