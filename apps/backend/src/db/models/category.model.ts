import mongoose, { Schema, Types } from 'mongoose';
import type { Model } from 'mongoose';
import type { ImageAsset, SeoMetadata } from '@platform/shared-types';
import { createBaseSchemaOptions } from '../conventions.js';

export interface CategoryDocument {
  slug: string;
  name: string;
  description?: string;
  parentId?: Types.ObjectId | null;
  image?: ImageAsset;
  attributeKeys: string[];
  seo?: SeoMetadata;
  order: number;
  active: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

const imageAssetSubSchema = new Schema<ImageAsset>(
  {
    id: { type: String, trim: true },
    url: { type: String, required: true, trim: true },
    alt: { type: String, required: true, trim: true, maxLength: 200 },
    width: { type: Number },
    height: { type: Number },
    publicId: { type: String, trim: true },
  },
  { _id: false },
);

const seoSubSchema = new Schema<SeoMetadata>(
  {
    title: { type: String, required: true, trim: true, maxLength: 160 },
    description: { type: String, required: true, trim: true, maxLength: 320 },
    keywords: [{ type: String, trim: true }],
    canonicalUrl: { type: String, trim: true },
    ogImage: { type: imageAssetSubSchema },
    noIndex: { type: Boolean },
  },
  { _id: false },
);

const categorySchema = new Schema<CategoryDocument>(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, maxLength: 120 },
    name: { type: String, required: true, trim: true, maxLength: 100 },
    description: { type: String, trim: true, maxLength: 500 },
    parentId: { type: Schema.Types.ObjectId, ref: 'Category', default: null, index: true },
    image: { type: imageAssetSubSchema },
    attributeKeys: [{ type: String, trim: true }],
    seo: { type: seoSubSchema },
    order: { type: Number, required: true, default: 0, min: 0 },
    active: { type: Boolean, required: true, default: true, index: true },
  },
  createBaseSchemaOptions({ collection: 'categories' }),
);

categorySchema.index({ active: 1, parentId: 1, order: 1 });

export const CategoryModel: Model<CategoryDocument> =
  mongoose.models.Category ?? mongoose.model<CategoryDocument>('Category', categorySchema);
