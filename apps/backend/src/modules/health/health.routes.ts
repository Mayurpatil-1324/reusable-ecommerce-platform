import { Router } from 'express';
import type { DatabaseManager } from '../../db/connection.js';

export interface HealthRouterDeps {
  db: Pick<DatabaseManager, 'isReady' | 'getStatus'>;
  clientId: string;
  configVersion: number;
}

export function createHealthRouter(deps: HealthRouterDeps): Router {
  const router = Router();

  router.get('/live', (req, res) => {
    res.status(200).json({
      success: true,
      data: {
        status: 'ok',
        uptimeSeconds: Math.round(process.uptime()),
      },
      meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
    });
  });

  router.get('/ready', (req, res) => {
    const dbReady = deps.db.isReady();
    const status = dbReady ? 200 : 503;

    res.status(status).json({
      success: dbReady,
      data: {
        status: dbReady ? 'ready' : 'not_ready',
        clientId: deps.clientId,
        configVersion: deps.configVersion,
        database: deps.db.getStatus(),
      },
      meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
    });
  });

  return router;
}
