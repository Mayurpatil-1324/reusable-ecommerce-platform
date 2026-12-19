import { Router } from 'express';
import type { RequestHandler } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import type { AuthService } from './auth.service.js';
import { loginSchema, registerSchema } from './auth.schemas.js';
import { clearAuthCookies, setAuthCookies } from './cookies.js';
import type { CookieConfig } from './cookies.js';

export interface AuthRouterDeps {
  authService: AuthService;
  cookieConfig: CookieConfig;
  authRateLimiter: RequestHandler;
  csrfMiddleware: RequestHandler;
}

export function createAuthRouter(deps: AuthRouterDeps): Router {
  const router = Router();

  router.post(
    '/register',
    deps.authRateLimiter,
    validateRequest({ body: registerSchema }),
    async (req, res, next) => {
      try {
        const result = await deps.authService.register(req.body, {
          userAgent: req.header('user-agent'),
          ipAddress: req.ip,
        });
        setAuthCookies(res, deps.cookieConfig, result.rawSessionToken, result.csrfToken);
        res.status(201).json({
          success: true,
          data: {
            user: result.user,
            csrfToken: result.csrfToken,
          },
          meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/login',
    deps.authRateLimiter,
    validateRequest({ body: loginSchema }),
    async (req, res, next) => {
      try {
        const result = await deps.authService.login(req.body, {
          userAgent: req.header('user-agent'),
          ipAddress: req.ip,
        });
        setAuthCookies(res, deps.cookieConfig, result.rawSessionToken, result.csrfToken);
        res.status(200).json({
          success: true,
          data: {
            user: result.user,
            csrfToken: result.csrfToken,
          },
          meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post('/logout', requireAuth, deps.csrfMiddleware, async (req, res, next) => {
    try {
      const rawToken = req.cookies?.[deps.cookieConfig.SESSION_COOKIE_NAME] as string | undefined;
      await deps.authService.logout(rawToken);
      clearAuthCookies(res, deps.cookieConfig);
      res.status(200).json({
        success: true,
        data: { loggedOut: true },
        meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', requireAuth, (req, res) => {
    res.status(200).json({
      success: true,
      data: {
        userId: req.auth!.userId,
        email: req.auth!.email,
        role: req.auth!.role,
        permissions: req.auth!.permissions,
      },
      meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
    });
  });

  return router;
}
