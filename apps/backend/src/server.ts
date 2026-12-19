import type { Server } from 'node:http';
import { createApp } from './app.js';
import { parseEnv } from './config/env.js';
import { loadStoreConfig } from './config/store-config.js';
import { createDatabaseManager } from './db/connection.js';
import { createLogger } from './logging/logger.js';

async function bootstrap() {
  const env = parseEnv(process.env);
  const logger = createLogger(env.LOG_LEVEL, `platform-backend-${env.CLIENT_ID}`);
  const storeConfig = loadStoreConfig(env.STORE_CONFIG_PATH, env.CLIENT_ID);

  const db = createDatabaseManager(
    {
      uri: env.MONGODB_URI,
      dbName: env.MONGODB_DB_NAME,
      clientId: env.CLIENT_ID,
      autoIndex: env.NODE_ENV !== 'production',
    },
    logger,
  );

  await db.connect();

  const app = createApp({ env, storeConfig, logger, db });
  const server: Server = app.listen(env.PORT, () => {
    logger.info(
      { port: env.PORT, env: env.NODE_ENV, clientId: env.CLIENT_ID, storeId: storeConfig.storeId },
      'Backend server started',
    );
  });

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Graceful shutdown initiated');

    server.close(async (err) => {
      if (err) {
        logger.error({ err }, 'Error closing HTTP server');
      }
      try {
        await db.disconnect();
      } catch (dbErr) {
        logger.error({ err: dbErr }, 'Error disconnecting MongoDB');
      }
      process.exit(err ? 1 : 0);
    });

    setTimeout(() => {
      logger.fatal('Forced exit after shutdown timeout');
      process.exit(1);
    }, 10_000).unref();
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('Fatal startup error:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
