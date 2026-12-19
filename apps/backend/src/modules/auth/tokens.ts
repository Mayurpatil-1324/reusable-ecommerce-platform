import crypto from 'node:crypto';

/**
 * Generates an opaque 256-bit session token (raw token sent only in HttpOnly cookie;
 * only its SHA-256 digest is persisted in the database).
 */
export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateCsrfToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}
