import { Router } from 'express';
import type { RequestHandler } from 'express';
import {
  idParamSchema,
  productCreateInputSchema,
  productListQuerySchema,
  productStatusUpdateSchema,
  productUpdateInputSchema,
  slugParamSchema,
} from '@platform/validation';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import type { ProductListFilter } from './products.repository.js';
import type { ProductService } from './products.service.js';

export interface ProductsRouterDeps {
  productService: ProductService;
  csrfMiddleware: RequestHandler;
}

export function createProductsRouter(deps: ProductsRouterDeps): Router {
  const router = Router();

  // Public catalog reads — strictly published + active only, no internal inventory fields
  router.get('/', validateRequest({ query: productListQuerySchema }), async (req, res, next) => {
    try {
      const query = req.validated!.query as ProductListFilter;
      const result = await deps.productService.listPublicProducts(query);
      res.status(200).json({
        success: true,
        data: result,
        meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/slug/:slug',
    validateRequest({ params: slugParamSchema }),
    async (req, res, next) => {
      try {
        const { slug } = req.validated!.params as { slug: string };
        const product = await deps.productService.getPublicProductBySlug(slug);
        res.status(200).json({
          success: true,
          data: product,
          meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  // Admin catalog reads (includes drafts, archived, reserved stock)
  router.get(
    '/admin',
    requireAuth,
    requirePermission('catalog:read'),
    validateRequest({ query: productListQuerySchema }),
    async (req, res, next) => {
      try {
        const query = req.validated!.query as ProductListFilter;
        const result = await deps.productService.listAdminProducts(query);
        res.status(200).json({
          success: true,
          data: result,
          meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/admin/:id',
    requireAuth,
    requirePermission('catalog:read'),
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.validated!.params as { id: string };
        const product = await deps.productService.getAdminProductById(id);
        res.status(200).json({
          success: true,
          data: product,
          meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  // Admin mutations
  router.post(
    '/',
    requireAuth,
    requirePermission('catalog:write'),
    deps.csrfMiddleware,
    validateRequest({ body: productCreateInputSchema }),
    async (req, res, next) => {
      try {
        const created = await deps.productService.createProduct(req.body);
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
    validateRequest({ params: idParamSchema, body: productUpdateInputSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.validated!.params as { id: string };
        const updated = await deps.productService.updateProduct(id, req.body);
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

  router.patch(
    '/:id/status',
    requireAuth,
    requirePermission('catalog:write'),
    deps.csrfMiddleware,
    validateRequest({ params: idParamSchema, body: productStatusUpdateSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.validated!.params as { id: string };
        const updated = await deps.productService.updateProductStatus(id, req.body);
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
