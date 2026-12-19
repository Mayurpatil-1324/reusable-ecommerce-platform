import mongoose, { Schema, Types } from 'mongoose';
import type { Model } from 'mongoose';
import { createBaseSchemaOptions } from '../conventions.js';

export interface SessionDocument {
  userId: Types.ObjectId;
  tokenHash: string;
  csrfToken: string;
  userAgent?: string;
  ipAddress?: string;
  lastActiveAt: Date;
  expiresAt: Date;
  revokedAt?: Date;
}

const sessionSchema = new Schema<SessionDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true, select: false },
    csrfToken: { type: String, required: true },
    userAgent: { type: String, maxLength: 400 },
    ipAddress: { type: String, maxLength: 64 },
    lastActiveAt: { type: Date, required: true, default: Date.now },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date },
  },
  createBaseSchemaOptions({ collection: 'sessions' }),
);

// Automatically purge expired sessions from MongoDB
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const SessionModel: Model<SessionDocument> =
  mongoose.models.Session ?? mongoose.model<SessionDocument>('Session', sessionSchema);
