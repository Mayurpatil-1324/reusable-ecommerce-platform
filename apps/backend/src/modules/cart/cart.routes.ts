import { Router } from 'express';
import type { RequestHandler } from 'express';
import {
  cartAddItemSchema,
  cartApplyCouponSchema,
  cartUpdateItemSchema,
  idParamSchema,
} from '@platform/validation';
import { requireAuth } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import type { CartService } from './cart.service.js';

export interface CartRouterDeps {
  cartService: CartService;
  csrfMiddleware: RequestHandler;
}

export function createCartRouter(deps: CartRouterDeps): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (req, res, next) => {
    try {
      const data = await deps.cartService.getCart(req.auth!.userId);
      res.status(200).json({
        success: true,
        data,
        meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/items',
    deps.csrfMiddleware,
    validateRequest({ body: cartAddItemSchema }),
    async (req, res, next) => {
      try {
        const data = await deps.cartService.addItem(req.auth!.userId, req.body);
        res.status(200).json({
          success: true,
          data,
          meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/items/:id',
    deps.csrfMiddleware,
    validateRequest({ params: idParamSchema, body: cartUpdateItemSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.validated!.params as { id: string };
        const data = await deps.cartService.updateItemQuantity(
          req.auth!.userId,
          id,
          req.body.quantity,
        );
        res.status(200).json({
          success: true,
          data,
          meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/items/:id',
    deps.csrfMiddleware,
    validateRequest({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.validated!.params as { id: string };
        const data = await deps.cartService.removeItem(req.auth!.userId, id);
        res.status(200).json({
          success: true,
          data,
          meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/coupon',
    deps.csrfMiddleware,
    validateRequest({ body: cartApplyCouponSchema }),
    async (req, res, next) => {
      try {
        const data = await deps.cartService.applyCoupon(req.auth!.userId, req.body.code);
        res.status(200).json({
          success: true,
          data,
          meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
