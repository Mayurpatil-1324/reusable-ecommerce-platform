import type { RequestHandler } from 'express';
import type { FeatureFlagKey, FeatureFlags, PermissionKey, UserRole } from '@platform/shared-types';
import { isFeatureEnabled } from '@platform/ecommerce-core';
import { AppError } from '../errors/app-error.js';
import type { AuthService } from '../modules/auth/auth.service.js';

export function createSessionResolver(
  authService: AuthService,
  sessionCookieName: string,
): RequestHandler {
  return async (req, _res, next) => {
    try {
      const rawToken = req.cookies?.[sessionCookieName] as string | undefined;
      if (!rawToken) {
        next();
        return;
      }

      const authContext = await authService.resolveSession(rawToken);
      if (authContext) {
        req.auth = authContext;
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export const requireAuth: RequestHandler = (req, _res, next) => {
  if (!req.auth) {
    next(AppError.unauthenticated('Authentication required'));
    return;
  }
  next();
};

export function requireRole(...allowedRoles: UserRole[]): RequestHandler {
  const allowedSet = new Set(allowedRoles);
  return (req, _res, next) => {
    if (!req.auth) {
      next(AppError.unauthenticated('Authentication required'));
      return;
    }
    if (!allowedSet.has(req.auth.role)) {
      next(AppError.forbidden('Insufficient role privileges'));
      return;
    }
    next();
  };
}

export function requirePermission(...requiredPermissions: PermissionKey[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) {
      next(AppError.unauthenticated('Authentication required'));
      return;
    }
    const granted = new Set(req.auth.permissions);
    const hasAll = requiredPermissions.every((perm) => granted.has(perm));
    if (!hasAll) {
      next(AppError.forbidden('Insufficient permissions'));
      return;
    }
    next();
  };
}

export function requireFeature(features: FeatureFlags, key: FeatureFlagKey): RequestHandler {
  return (_req, _res, next) => {
    if (!isFeatureEnabled(features, key)) {
      next(AppError.forbidden(`Feature "${key}" is disabled for this store`, 'FEATURE_DISABLED'));
      return;
    }
    next();
  };
}
