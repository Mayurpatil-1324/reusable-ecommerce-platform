import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { FeatureFlags } from '@platform/shared-types';
import { couponCreateInputSchema, couponUpdateInputSchema } from '@platform/validation';
import { requireAuth, requireFeature, requirePermission } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import type { CouponService } from './coupons.service.js';

export interface CouponsRouterDeps {
  couponService: CouponService;
  features: FeatureFlags;
  csrfMiddleware: RequestHandler;
}

export function createCouponsRouter(deps: CouponsRouterDeps): Router {
  const router = Router();
  router.use(requireFeature(deps.features, 'coupons'));
  router.use(requireAuth, requirePermission('marketing:write'));

  router.get('/', async (req, res, next) => {
    try {
      const coupons = await deps.couponService.listCoupons();
      res.status(200).json({
        success: true,
        data: coupons,
        meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/',
    deps.csrfMiddleware,
    validateRequest({ body: couponCreateInputSchema }),
    async (req, res, next) => {
      try {
        const coupon = await deps.couponService.createCoupon(req.body);
        res.status(201).json({
          success: true,
          data: coupon,
          meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/:code',
    deps.csrfMiddleware,
    validateRequest({ body: couponUpdateInputSchema }),
    async (req, res, next) => {
      try {
        const code = String(req.params.code ?? '');
        const coupon = await deps.couponService.updateCoupon(code, req.body);
        res.status(200).json({
          success: true,
          data: coupon,
          meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
