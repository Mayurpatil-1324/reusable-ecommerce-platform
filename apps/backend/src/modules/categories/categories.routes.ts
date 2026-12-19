import { Router } from 'express';
import type { RequestHandler } from 'express';
import {
  categoryCreateInputSchema,
  categoryUpdateInputSchema,
  idParamSchema,
} from '@platform/validation';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import type { CategoryService } from './categories.service.js';

export interface CategoriesRouterDeps {
  categoryService: CategoryService;
  csrfMiddleware: RequestHandler;
}

export function createCategoriesRouter(deps: CategoriesRouterDeps): Router {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const categories = await deps.categoryService.listCategories({ includeInactive: false });
      res.status(200).json({
        success: true,
        data: categories,
        meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/hierarchy', async (req, res, next) => {
    try {
      const tree = await deps.categoryService.getCategoryHierarchy({ includeInactive: false });
      res.status(200).json({
        success: true,
        data: tree,
        meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/admin', requireAuth, requirePermission('catalog:read'), async (req, res, next) => {
    try {
      const categories = await deps.categoryService.listCategories({ includeInactive: true });
      res.status(200).json({
        success: true,
        data: categories,
        meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/',
    requireAuth,
    requirePermission('catalog:write'),
    deps.csrfMiddleware,
    validateRequest({ body: categoryCreateInputSchema }),
    async (req, res, next) => {
      try {
        const created = await deps.categoryService.createCategory(req.body);
        res.status(201).json({
          success: true,
          data: created,
          meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:id',
    requireAuth,
    requirePermission('catalog:write'),
    deps.csrfMiddleware,
    validateRequest({ params: idParamSchema, body: categoryUpdateInputSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.validated!.params as { id: string };
        const updated = await deps.categoryService.updateCategory(id, req.body);
        res.status(200).json({
          success: true,
          data: updated,
          meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
