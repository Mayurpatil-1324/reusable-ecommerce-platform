import type { SchemaOptions } from 'mongoose';

/**
 * Shared Mongoose schema options for reusable client-isolated models.
 * - Uses timestamps (createdAt / updatedAt)
 * - Strips internal __v and maps _id -> id on JSON serialization
 * - Enables strict mode so unknown fields are not silently persisted
 */
export function createBaseSchemaOptions<T = Record<string, unknown>>(
  extra: SchemaOptions<T> = {},
): SchemaOptions<T> {
  return {
    timestamps: true,
    strict: true,
    versionKey: 'schemaDocVersion',
    toJSON: {
      virtuals: true,
      transform: (_doc, ret) => {
        const record = ret as Record<string, unknown>;
        if (record._id !== undefined) {
          record.id = String(record._id);
          delete record._id;
        }
        delete record.schemaDocVersion;
        delete record.passwordHash;
        delete record.tokenHash;
        return record;
      },
    },
    ...extra,
  };
}
