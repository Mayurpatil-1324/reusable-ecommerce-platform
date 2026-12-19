import { Types } from 'mongoose';
import type { Category } from '@platform/shared-types';
import { CategoryModel } from '../../db/models/category.model.js';

export interface CategoryRepository {
  findAll(): Promise<Category[]>;
  findById(id: string): Promise<Category | null>;
  findBySlug(slug: string): Promise<Category | null>;
  create(input: Omit<Category, 'id' | 'createdAt' | 'updatedAt'>): Promise<Category>;
  update(
    id: string,
    patch: Partial<Omit<Category, 'id' | 'createdAt' | 'updatedAt'>>,
  ): Promise<Category | null>;
}

function mapCategoryDoc(doc: {
  _id: unknown;
  slug: string;
  name: string;
  description?: string;
  parentId?: Types.ObjectId | null;
  image?: Category['image'];
  attributeKeys: string[];
  seo?: Category['seo'];
  order: number;
  active: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}): Category {
  return {
    id: String(doc._id),
    slug: doc.slug,
    name: doc.name,
    ...(doc.description !== undefined ? { description: doc.description } : {}),
    ...(doc.parentId ? { parentId: String(doc.parentId) } : {}),
    ...(doc.image ? { image: doc.image } : {}),
    attributeKeys: doc.attributeKeys ?? [],
    ...(doc.seo ? { seo: doc.seo } : {}),
    order: doc.order,
    active: doc.active,
    ...(doc.createdAt ? { createdAt: doc.createdAt.toISOString() } : {}),
    ...(doc.updatedAt ? { updatedAt: doc.updatedAt.toISOString() } : {}),
  };
}

export const mongooseCategoryRepository: CategoryRepository = {
  async findAll() {
    const docs = await CategoryModel.find().sort({ order: 1, name: 1 }).lean();
    return docs.map(mapCategoryDoc);
  },

  async findById(id) {
    if (!Types.ObjectId.isValid(id)) return null;
    const doc = await CategoryModel.findById(id).lean();
    return doc ? mapCategoryDoc(doc) : null;
  },

  async findBySlug(slug) {
    const doc = await CategoryModel.findOne({ slug: slug.toLowerCase() }).lean();
    return doc ? mapCategoryDoc(doc) : null;
  },

  async create(input) {
    const doc = await CategoryModel.create({
      ...input,
      parentId: input.parentId ? new Types.ObjectId(input.parentId) : null,
    });
    return mapCategoryDoc(doc.toObject());
  },

  async update(id, patch) {
    if (!Types.ObjectId.isValid(id)) return null;
    const updatePayload: Record<string, unknown> = { ...patch };
    if ('parentId' in patch) {
      updatePayload.parentId = patch.parentId ? new Types.ObjectId(patch.parentId) : null;
    }
    const doc = await CategoryModel.findByIdAndUpdate(
      id,
      { $set: updatePayload },
      { new: true, runValidators: true },
    ).lean();
    return doc ? mapCategoryDoc(doc) : null;
  },
};
