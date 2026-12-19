import type { CookieOptions, Response } from 'express';
import type { AppEnv } from '../../config/env.js';

export type CookieConfig = Pick<
  AppEnv,
  'SESSION_COOKIE_NAME' | 'CSRF_COOKIE_NAME' | 'COOKIE_SECURE' | 'COOKIE_DOMAIN' | 'SESSION_TTL_HOURS'
>;

function baseCookieOptions(config: CookieConfig): CookieOptions {
  return {
    secure: config.COOKIE_SECURE,
    sameSite: 'lax',
    path: '/',
    ...(config.COOKIE_DOMAIN ? { domain: config.COOKIE_DOMAIN } : {}),
  };
}

export function setAuthCookies(
  res: Response,
  config: CookieConfig,
  rawSessionToken: string,
  csrfToken: string,
): void {
  const maxAgeMs = config.SESSION_TTL_HOURS * 60 * 60 * 1000;
  const base = baseCookieOptions(config);

  res.cookie(config.SESSION_COOKIE_NAME, rawSessionToken, {
    ...base,
    httpOnly: true,
    maxAge: maxAgeMs,
  });

  // CSRF token cookie is intentionally readable by JS for double-submit header pattern
  res.cookie(config.CSRF_COOKIE_NAME, csrfToken, {
    ...base,
    httpOnly: false,
    maxAge: maxAgeMs,
  });
}

export function clearAuthCookies(res: Response, config: CookieConfig): void {
  const base = baseCookieOptions(config);
  res.clearCookie(config.SESSION_COOKIE_NAME, { ...base, httpOnly: true });
  res.clearCookie(config.CSRF_COOKIE_NAME, { ...base, httpOnly: false });
}
