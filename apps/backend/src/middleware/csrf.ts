import crypto from 'node:crypto';
import type { RequestHandler } from 'express';
import { AppError } from '../errors/app-error.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function timingSafeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Double-submit CSRF verification for cookie-authenticated mutating requests.
 * Requires X-CSRF-Token header to match the authenticated session's CSRF token
 * (or the CSRF cookie when not yet bound to a session).
 */
export function createCsrfMiddleware(csrfCookieName: string): RequestHandler {
  return (req, _res, next) => {
    if (SAFE_METHODS.has(req.method)) {
      next();
      return;
    }

    const headerToken = req.header('x-csrf-token');
    const expectedToken = req.auth?.csrfToken ?? (req.cookies?.[csrfCookieName] as string | undefined);

    if (!headerToken || !expectedToken || !timingSafeEquals(headerToken, expectedToken)) {
      next(AppError.forbidden('Invalid or missing CSRF token', 'UNAUTHORIZED'));
      return;
    }

    next();
  };
}
