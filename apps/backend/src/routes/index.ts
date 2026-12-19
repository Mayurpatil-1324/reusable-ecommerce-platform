import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { StoreConfig } from '@platform/shared-types';
import type { AuthService, AuthUserRepository } from '../modules/auth/auth.service.js';
import type { CookieConfig } from '../modules/auth/cookies.js';
import { createAuthRouter } from '../modules/auth/auth.routes.js';
import { createCategoriesRouter } from '../modules/categories/categories.routes.js';
import type { CategoryService } from '../modules/categories/categories.service.js';
import { createInventoryRouter } from '../modules/inventory/inventory.routes.js';
import type { InventoryService } from '../modules/inventory/inventory.service.js';
import { createProductsRouter } from '../modules/products/products.routes.js';
import type { ProductService } from '../modules/products/products.service.js';
import { createStoreConfigRouter } from '../modules/store-config/store-config.routes.js';
import { createUsersRouter } from '../modules/users/users.routes.js';

export interface ApiRouterDeps {
  storeConfig: StoreConfig;
  authService: AuthService;
  usersRepo: AuthUserRepository;
  categoryService: CategoryService;
  productService: ProductService;
  inventoryService: InventoryService;
  cookieConfig: CookieConfig;
  authRateLimiter: RequestHandler;
  csrfMiddleware: RequestHandler;
}

export function createApiV1Router(deps: ApiRouterDeps): Router {
  const router = Router();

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

  return router;
}
