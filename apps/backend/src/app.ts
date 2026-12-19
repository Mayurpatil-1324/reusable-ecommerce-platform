import cookieParser from 'cookie-parser';
import express from 'express';
import type { Express } from 'express';
import type { PaymentProviderKey, StoreConfig } from '@platform/shared-types';
import {
  createCodPaymentAdapter,
  createMockPaymentAdapter,
  createRazorpayAdapter,
} from './adapters/payments/payment-provider.adapter.js';
import type { PaymentProviderAdapter } from './adapters/payments/payment-provider.adapter.js';
import { createMockShippingAdapter } from './adapters/shipping/shipping-provider.adapter.js';
import type { ShippingProviderAdapter } from './adapters/shipping/shipping-provider.adapter.js';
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
import { mongooseCartRepository } from './modules/cart/cart.repository.js';
import type { CartRepository } from './modules/cart/cart.repository.js';
import { createCartService } from './modules/cart/cart.service.js';
import { mongooseCategoryRepository } from './modules/categories/categories.repository.js';
import type { CategoryRepository } from './modules/categories/categories.repository.js';
import { createCategoryService } from './modules/categories/categories.service.js';
import { mongooseCouponRepository } from './modules/coupons/coupons.repository.js';
import type { CouponRepository } from './modules/coupons/coupons.repository.js';
import { createCouponService } from './modules/coupons/coupons.service.js';
import { createHealthRouter } from './modules/health/health.routes.js';
import { mongooseInventoryRepository } from './modules/inventory/inventory.repository.js';
import type { InventoryRepository } from './modules/inventory/inventory.repository.js';
import { createInventoryService } from './modules/inventory/inventory.service.js';
import {
  mongooseOrderRepository,
  mongoosePaymentRepository,
  mongooseShipmentRepository,
} from './modules/orders/orders.repository.js';
import type {
  OrderRepository,
  PaymentRepository,
  ShipmentRepository,
} from './modules/orders/orders.repository.js';
import { createOrdersService } from './modules/orders/orders.service.js';
import { mongooseProductRepository } from './modules/products/products.repository.js';
import type { ProductRepository } from './modules/products/products.repository.js';
import { createProductService } from './modules/products/products.service.js';
import { mongooseWishlistRepository } from './modules/wishlist/wishlist.repository.js';
import type { WishlistRepository } from './modules/wishlist/wishlist.repository.js';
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
  couponsRepo?: CouponRepository;
  cartRepo?: CartRepository;
  wishlistRepo?: WishlistRepository;
  ordersRepo?: OrderRepository;
  paymentsRepo?: PaymentRepository;
  shipmentsRepo?: ShipmentRepository;
  paymentAdapters?: Partial<Record<PaymentProviderKey, PaymentProviderAdapter>>;
  shippingAdapter?: ShippingProviderAdapter;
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
  const couponsRepo = deps.couponsRepo ?? mongooseCouponRepository;
  const cartRepo = deps.cartRepo ?? mongooseCartRepository;
  const wishlistRepo = deps.wishlistRepo ?? mongooseWishlistRepository;
  const ordersRepo = deps.ordersRepo ?? mongooseOrderRepository;
  const paymentsRepo = deps.paymentsRepo ?? mongoosePaymentRepository;
  const shipmentsRepo = deps.shipmentsRepo ?? mongooseShipmentRepository;

  const paymentAdapters: Partial<Record<PaymentProviderKey, PaymentProviderAdapter>> =
    deps.paymentAdapters ?? {
      cod: createCodPaymentAdapter(),
      mock: createMockPaymentAdapter({ webhookSecret: env.MOCK_WEBHOOK_SECRET }),
      razorpay: createRazorpayAdapter({ webhookSecret: env.RAZORPAY_WEBHOOK_SECRET }),
    };

  const shippingAdapter = deps.shippingAdapter ?? createMockShippingAdapter();

  const authService = createAuthService({
    users: usersRepo,
    sessions: sessionsRepo,
    sessionTtlHours: env.SESSION_TTL_HOURS,
  });

  const categoryService = createCategoryService({
    categoriesRepo,
    storeConfig,
  });

  // Automatically initializes zero-stock Inventory records for new product/variant SKUs
  const productService = createProductService({
    productsRepo,
    categoriesRepo,
    storeConfig,
    inventoryRepo,
  });

  const inventoryService = createInventoryService({
    inventoryRepo,
    now: deps.now,
  });

  const couponService = createCouponService({
    couponsRepo,
    now: deps.now,
  });

  const cartService = createCartService({
    cartRepo,
    productsRepo,
    inventoryRepo,
    couponsRepo,
    currency: storeConfig.currency,
    now: deps.now,
  });

  const ordersService = createOrdersService({
    ordersRepo,
    paymentsRepo,
    shipmentsRepo,
    cartRepo,
    productsRepo,
    couponsRepo,
    inventoryService,
    paymentAdapters,
    shippingAdapter,
    currency: storeConfig.currency,
    allowMockPayments: env.ALLOW_MOCK_PAYMENTS,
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

  // Preserve raw JSON body buffer for cryptographic webhook HMAC signature verification
  app.use(
    express.json({
      limit: env.BODY_LIMIT,
      verify: (req, _res, buf) => {
        (req as express.Request).rawBody = buf;
      },
    }),
  );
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
      productsRepo,
      inventoryService,
      couponService,
      cartService,
      wishlistRepo,
      ordersService,
      shippingAdapter,
      allowMockPayments: env.ALLOW_MOCK_PAYMENTS,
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
