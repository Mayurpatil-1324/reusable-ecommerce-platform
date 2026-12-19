import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { StoreConfig } from '@platform/shared-types';
import type { AuthService, AuthUserRepository } from '../modules/auth/auth.service.js';
import type { CookieConfig } from '../modules/auth/cookies.js';
import { createAuthRouter } from '../modules/auth/auth.routes.js';
import { createStoreConfigRouter } from '../modules/store-config/store-config.routes.js';
import { createUsersRouter } from '../modules/users/users.routes.js';

export interface ApiRouterDeps {
  storeConfig: StoreConfig;
  authService: AuthService;
  usersRepo: AuthUserRepository;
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

  return router;
}
