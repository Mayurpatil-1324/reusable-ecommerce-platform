import mongoose, { Schema } from 'mongoose';
import type { Model } from 'mongoose';
import { createBaseSchemaOptions } from '../conventions.js';

export interface SchemaMigrationDocument {
  version: string;
  name: string;
  checksum: string;
  appliedAt: Date;
}

const schemaMigrationSchema = new Schema<SchemaMigrationDocument>(
  {
    version: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    checksum: { type: String, required: true, trim: true },
    appliedAt: { type: Date, required: true, default: Date.now },
  },
  createBaseSchemaOptions({ collection: 'schema_migrations' }),
);

export const SchemaMigrationModel: Model<SchemaMigrationDocument> =
  mongoose.models.SchemaMigration ??
  mongoose.model<SchemaMigrationDocument>('SchemaMigration', schemaMigrationSchema);
