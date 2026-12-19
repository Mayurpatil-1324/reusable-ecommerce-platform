import { Router } from 'express';
import { AppError } from '../../errors/app-error.js';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import { toSafeUserDTO } from '../auth/auth.service.js';
import type { AuthUserRepository } from '../auth/auth.service.js';

export interface UsersRouterDeps {
  usersRepo: AuthUserRepository;
}

export function createUsersRouter(deps: UsersRouterDeps): Router {
  const router = Router();

  router.get('/me', requireAuth, async (req, res, next) => {
    try {
      const user = await deps.usersRepo.findById(req.auth!.userId);
      if (!user || !user.isActive) {
        throw AppError.unauthenticated('Account not found or inactive');
      }
      res.status(200).json({
        success: true,
        data: toSafeUserDTO(user),
        meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  });

  // Backend RBAC foundation check for admin-scoped access
  router.get('/access-check', requireAuth, requirePermission('customers:read'), (req, res) => {
    res.status(200).json({
      success: true,
      data: {
        authorized: true,
        role: req.auth!.role,
        permissions: req.auth!.permissions,
      },
      meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
    });
  });

  return router;
}
