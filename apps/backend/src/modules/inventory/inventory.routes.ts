import { Router } from 'express';
import type { RequestHandler } from 'express';
import {
  inventoryAdjustSchema,
  skuParamSchema,
  stockCommitSchema,
  stockReleaseSchema,
  stockReserveSchema,
} from '@platform/validation';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import type { InventoryService } from './inventory.service.js';

export interface InventoryRouterDeps {
  inventoryService: InventoryService;
  csrfMiddleware: RequestHandler;
}

export function createInventoryRouter(deps: InventoryRouterDeps): Router {
  const router = Router();

  // All inventory endpoints are strictly permission-gated (never exposed publicly)
  router.use(requireAuth, requirePermission('inventory:write'));

  router.get(
    '/:sku',
    validateRequest({ params: skuParamSchema }),
    async (req, res, next) => {
      try {
        const { sku } = req.validated!.params as { sku: string };
        const data = await deps.inventoryService.getInventoryBySku(sku);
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
    '/adjust',
    deps.csrfMiddleware,
    validateRequest({ body: inventoryAdjustSchema }),
    async (req, res, next) => {
      try {
        const data = await deps.inventoryService.adjustInventory({
          ...req.body,
          actorUserId: req.auth!.userId,
        });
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
    '/reserve',
    deps.csrfMiddleware,
    validateRequest({ body: stockReserveSchema }),
    async (req, res, next) => {
      try {
        const data = await deps.inventoryService.reserveStock({
          ...req.body,
          actorUserId: req.auth!.userId,
        });
        res.status(201).json({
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
    '/release',
    deps.csrfMiddleware,
    validateRequest({ body: stockReleaseSchema }),
    async (req, res, next) => {
      try {
        const data = await deps.inventoryService.releaseReservation({
          ...req.body,
          actorUserId: req.auth!.userId,
        });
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
    '/commit',
    deps.csrfMiddleware,
    validateRequest({ body: stockCommitSchema }),
    async (req, res, next) => {
      try {
        const data = await deps.inventoryService.commitReservation({
          ...req.body,
          actorUserId: req.auth!.userId,
        });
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
