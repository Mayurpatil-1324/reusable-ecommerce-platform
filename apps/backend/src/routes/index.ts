import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { StoreConfig } from '@platform/shared-types';
import type { ShippingProviderAdapter } from '../adapters/shipping/shipping-provider.adapter.js';
import type { AuthService, AuthUserRepository } from '../modules/auth/auth.service.js';
import type { CookieConfig } from '../modules/auth/cookies.js';
import { createAuthRouter } from '../modules/auth/auth.routes.js';
import { createCartRouter } from '../modules/cart/cart.routes.js';
import type { CartService } from '../modules/cart/cart.service.js';
import { createCategoriesRouter } from '../modules/categories/categories.routes.js';
import type { CategoryService } from '../modules/categories/categories.service.js';
import { createCouponsRouter } from '../modules/coupons/coupons.routes.js';
import type { CouponService } from '../modules/coupons/coupons.service.js';
import { createInventoryRouter } from '../modules/inventory/inventory.routes.js';
import type { InventoryService } from '../modules/inventory/inventory.service.js';
import {
  createCheckoutRouter,
  createOrdersRouter,
  createPaymentsRouter,
  createShippingRouter,
  createWebhooksRouter,
} from '../modules/orders/orders.routes.js';
import type { OrdersService } from '../modules/orders/orders.service.js';
import { createProductsRouter } from '../modules/products/products.routes.js';
import type { ProductRepository } from '../modules/products/products.repository.js';
import type { ProductService } from '../modules/products/products.service.js';
import { createStoreConfigRouter } from '../modules/store-config/store-config.routes.js';
import { createUsersRouter } from '../modules/users/users.routes.js';
import type { WishlistRepository } from '../modules/wishlist/wishlist.repository.js';
import { createWishlistRouter } from '../modules/wishlist/wishlist.routes.js';

export interface ApiRouterDeps {
  storeConfig: StoreConfig;
  authService: AuthService;
  usersRepo: AuthUserRepository;
  categoryService: CategoryService;
  productService: ProductService;
  productsRepo: ProductRepository;
  inventoryService: InventoryService;
  couponService: CouponService;
  cartService: CartService;
  wishlistRepo: WishlistRepository;
  ordersService: OrdersService;
  shippingAdapter: ShippingProviderAdapter;
  allowMockPayments: boolean;
  cookieConfig: CookieConfig;
  authRateLimiter: RequestHandler;
  csrfMiddleware: RequestHandler;
}

export function createApiV1Router(deps: ApiRouterDeps): Router {
  const router = Router();

  const ordersRoutersDeps = {
    ordersService: deps.ordersService,
    shippingAdapter: deps.shippingAdapter,
    currency: deps.storeConfig.currency,
    allowMockPayments: deps.allowMockPayments,
    csrfMiddleware: deps.csrfMiddleware,
  };

  router.use('/store-config', createStoreConfigRouter(deps.storeConfig));
  router.use(
    '/auth',
    createAuthRouter({
      authService: deps.authService,
      cookieConfig: deps.cookieConfig,
      authRateLimiter: deps.authRateLimiter,
      csrfMiddleware: deps.csrfMiddleware,
    }),
  );
  router.use('/users', createUsersRouter({ usersRepo: deps.usersRepo }));
  router.use(
    '/categories',
    createCategoriesRouter({
      categoryService: deps.categoryService,
      csrfMiddleware: deps.csrfMiddleware,
    }),
  );
  router.use(
    '/products',
    createProductsRouter({
      productService: deps.productService,
      csrfMiddleware: deps.csrfMiddleware,
    }),
  );
  router.use(
    '/inventory',
    createInventoryRouter({
      inventoryService: deps.inventoryService,
      csrfMiddleware: deps.csrfMiddleware,
    }),
  );
  router.use(
    '/coupons',
    createCouponsRouter({
      couponService: deps.couponService,
      features: deps.storeConfig.features,
      csrfMiddleware: deps.csrfMiddleware,
    }),
  );
  router.use(
    '/cart',
    createCartRouter({
      cartService: deps.cartService,
      csrfMiddleware: deps.csrfMiddleware,
    }),
  );
  router.use(
    '/wishlist',
    createWishlistRouter({
      wishlistRepo: deps.wishlistRepo,
      productsRepo: deps.productsRepo,
      features: deps.storeConfig.features,
      csrfMiddleware: deps.csrfMiddleware,
    }),
  );
  router.use('/checkout', createCheckoutRouter(ordersRoutersDeps));
  router.use('/orders', createOrdersRouter(ordersRoutersDeps));
  router.use('/payments', createPaymentsRouter(ordersRoutersDeps));
  router.use('/shipping', createShippingRouter(ordersRoutersDeps));
  router.use('/webhooks', createWebhooksRouter(deps.ordersService));

  return router;
}
