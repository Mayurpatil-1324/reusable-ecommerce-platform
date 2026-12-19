import cookieParser from 'cookie-parser';
import express from 'express';
import type { Express } from 'express';
import type { StoreConfig } from '@platform/shared-types';
import type { AppEnv } from './config/env.js';
import type { DatabaseManager } from './db/connection.js';
import { createErrorHandler, notFoundHandler } from './errors/error-handler.js';
import type { Logger } from './logging/logger.js';
import { createSessionResolver } from './middleware/auth.js';
import { createCsrfMiddleware } from './middleware/csrf.js';
import { requestIdMiddleware } from './middleware/request-id.js';
import { createRequestLogger } from './middleware/request-logger.js';
import {
  createAuthRateLimiter,
  createCorsMiddleware,
  createGlobalRateLimiter,
  createHelmetMiddleware,
} from './middleware/security.js';
import {
  createAuthService,
  mongooseAuthSessionRepository,
  mongooseAuthUserRepository,
} from './modules/auth/auth.service.js';
import type { AuthSessionRepository, AuthUserRepository } from './modules/auth/auth.service.js';
import { mongooseCategoryRepository } from './modules/categories/categories.repository.js';
import type { CategoryRepository } from './modules/categories/categories.repository.js';
import { createCategoryService } from './modules/categories/categories.service.js';
import { createHealthRouter } from './modules/health/health.routes.js';
import { mongooseInventoryRepository } from './modules/inventory/inventory.repository.js';
import type { InventoryRepository } from './modules/inventory/inventory.repository.js';
import { createInventoryService } from './modules/inventory/inventory.service.js';
import { mongooseProductRepository } from './modules/products/products.repository.js';
import type { ProductRepository } from './modules/products/products.repository.js';
import { createProductService } from './modules/products/products.service.js';
import { createApiV1Router } from './routes/index.js';

export interface CreateAppDeps {
  env: AppEnv;
  storeConfig: StoreConfig;
  logger: Logger;
  db: Pick<DatabaseManager, 'isReady' | 'getStatus'>;
  usersRepo?: AuthUserRepository;
  sessionsRepo?: AuthSessionRepository;
  categoriesRepo?: CategoryRepository;
  productsRepo?: ProductRepository;
  inventoryRepo?: InventoryRepository;
  now?: () => Date;
}

/**
 * Pure Express app factory separated from server startup for reliable testing.
 */
export function createApp(deps: CreateAppDeps): Express {
  const { env, storeConfig, logger, db } = deps;
  const usersRepo = deps.usersRepo ?? mongooseAuthUserRepository;
  const sessionsRepo = deps.sessionsRepo ?? mongooseAuthSessionRepository;
  const categoriesRepo = deps.categoriesRepo ?? mongooseCategoryRepository;
  const productsRepo = deps.productsRepo ?? mongooseProductRepository;
  const inventoryRepo = deps.inventoryRepo ?? mongooseInventoryRepository;

  const authService = createAuthService({
    users: usersRepo,
    sessions: sessionsRepo,
    sessionTtlHours: env.SESSION_TTL_HOURS,
  });

  const categoryService = createCategoryService({
    categoriesRepo,
    storeConfig,
  });

  const productService = createProductService({
    productsRepo,
    categoriesRepo,
    storeConfig,
  });

  const inventoryService = createInventoryService({
    inventoryRepo,
    now: deps.now,
  });

  const app = express();
  app.disable('x-powered-by');
  if (env.TRUST_PROXY > 0) {
    app.set('trust proxy', env.TRUST_PROXY);
  }

  // Request correlation & logging
  app.use(requestIdMiddleware);
  app.use(createRequestLogger(logger));

  // Security headers & CORS allowlist
  app.use(createHelmetMiddleware());
  app.use(createCorsMiddleware(env.CORS_ALLOWED_ORIGINS));

  // Body & cookie parsing with strict payload size limits
  app.use(express.json({ limit: env.BODY_LIMIT }));
  app.use(express.urlencoded({ extended: false, limit: env.BODY_LIMIT }));
  app.use(cookieParser());

  // Health probes (outside global rate limit so orchestrator probes stay reliable)
  app.use(
    '/health',
    createHealthRouter({
      db,
      clientId: env.CLIENT_ID,
      configVersion: storeConfig.schemaVersion,
    }),
  );

  // Global rate limiting for API routes
  const globalLimiter = createGlobalRateLimiter(env);
  const authRateLimiter = createAuthRateLimiter(env);
  const csrfMiddleware = createCsrfMiddleware(env.CSRF_COOKIE_NAME);

  app.use('/api', globalLimiter);
  app.use('/api', createSessionResolver(authService, env.SESSION_COOKIE_NAME));

  app.use(
    '/api/v1',
    createApiV1Router({
      storeConfig,
      authService,
      usersRepo,
      categoryService,
      productService,
      inventoryService,
      cookieConfig: {
        SESSION_COOKIE_NAME: env.SESSION_COOKIE_NAME,
        CSRF_COOKIE_NAME: env.CSRF_COOKIE_NAME,
        COOKIE_SECURE: env.COOKIE_SECURE,
        COOKIE_DOMAIN: env.COOKIE_DOMAIN,
        SESSION_TTL_HOURS: env.SESSION_TTL_HOURS,
      },
      authRateLimiter,
      csrfMiddleware,
    }),
  );

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger, env.NODE_ENV === 'development' || env.NODE_ENV === 'test'));

  return app;
}
