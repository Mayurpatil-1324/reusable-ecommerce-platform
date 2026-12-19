import { Router } from 'express';
import type { StoreConfig } from '@platform/shared-types';

export function createStoreConfigRouter(storeConfig: StoreConfig): Router {
  const router = Router();

  router.get('/', (req, res) => {
    res.status(200).json({
      success: true,
      data: storeConfig,
      meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
    });
  });

  return router;
}
