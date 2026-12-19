import mongoose, { Schema } from 'mongoose';
import type { Model } from 'mongoose';
import type {
  Money,
  ProductAttributes,
  ProductImage,
  ProductPublicationStatus,
  ProductStatus,
  ProductVariant,
  SeoMetadata,
} from '@platform/shared-types';
import { createBaseSchemaOptions } from '../conventions.js';

export interface ProductDocument {
  name: string;
  slug: string;
  description: string;
  shortDescription?: string;
  brandId: string;
  brandName?: string;
  categoryId: string;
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
  publicationStatus: ProductPublicationStatus;
  ratingAverage?: number;
  ratingCount?: number;
  seo?: SeoMetadata;
  createdAt?: Date;
  updatedAt?: Date;
}

const moneySubSchema = new Schema<Money>(
  {
    amountMinor: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true, enum: ['INR', 'USD', 'EUR', 'GBP', 'AED'] },
  },
  { _id: false },
);

const productImageSubSchema = new Schema<ProductImage>(
  {
    id: { type: String, trim: true },
    url: { type: String, required: true, trim: true },
    alt: { type: String, required: true, trim: true, maxLength: 200 },
    width: { type: Number },
    height: { type: Number },
    publicId: { type: String, trim: true },
    isPrimary: { type: Boolean },
    order: { type: Number, required: true, min: 0, default: 0 },
  },
  { _id: false },
);

const variantSubSchema = new Schema<ProductVariant>(
  {
    id: { type: String, required: true, trim: true },
    sku: { type: String, required: true, trim: true, maxLength: 64 },
    name: { type: String, required: true, trim: true, maxLength: 120 },
    optionValues: { type: Schema.Types.Mixed, required: true, default: {} },
    price: { type: moneySubSchema, required: true },
    compareAtPrice: { type: moneySubSchema },
    stock: { type: Number, required: true, min: 0, default: 0 },
    reservedStock: { type: Number, min: 0, default: 0 },
    images: { type: [productImageSubSchema], default: [] },
    isDefault: { type: Boolean, default: false },
    active: { type: Boolean, required: true, default: true },
  },
  { _id: false },
);

const productSchema = new Schema<ProductDocument>(
  {
    name: { type: String, required: true, trim: true, maxLength: 180 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, maxLength: 120 },
    description: { type: String, required: true, trim: true, maxLength: 5000 },
    shortDescription: { type: String, trim: true, maxLength: 320 },
    brandId: { type: String, required: true, trim: true, index: true },
    brandName: { type: String, trim: true, maxLength: 100 },
    categoryId: { type: String, required: true, trim: true, index: true },
    categorySlug: { type: String, required: true, lowercase: true, trim: true, index: true },
    sku: { type: String, required: true, unique: true, trim: true, maxLength: 64 },
    basePrice: { type: moneySubSchema, required: true },
    compareAtPrice: { type: moneySubSchema },
    discountPercent: { type: Number, min: 0, max: 95 },
    images: { type: [productImageSubSchema], default: [] },
    variants: { type: [variantSubSchema], default: [] },
    stock: { type: Number, required: true, min: 0, default: 0 },
    attributes: { type: Schema.Types.Mixed, default: {} },
    tags: [{ type: String, trim: true, lowercase: true }],
    status: {
      type: String,
      required: true,
      enum: ['draft', 'active', 'archived', 'out_of_stock'],
      default: 'draft',
    },
    publicationStatus: {
      type: String,
      required: true,
      enum: ['draft', 'published', 'archived'],
      default: 'draft',
    },
    ratingAverage: { type: Number, min: 0, max: 5 },
    ratingCount: { type: Number, min: 0, default: 0 },
    seo: { type: Schema.Types.Mixed },
  },
  createBaseSchemaOptions({ collection: 'products' }),
);

// Unique variant SKU within a client database (sparse so products with 0 variants are allowed)
productSchema.index({ 'variants.sku': 1 }, { unique: true, sparse: true });
// Storefront listing & filtering compound indexes
productSchema.index({ publicationStatus: 1, status: 1, categorySlug: 1, 'basePrice.amountMinor': 1 });
productSchema.index({ publicationStatus: 1, status: 1, createdAt: -1 });
productSchema.index({ tags: 1 });
productSchema.index({ name: 'text', description: 'text', tags: 'text', brandName: 'text' });

export const ProductModel: Model<ProductDocument> =
  mongoose.models.Product ?? mongoose.model<ProductDocument>('Product', productSchema);
