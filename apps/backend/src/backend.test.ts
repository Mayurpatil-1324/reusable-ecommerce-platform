import crypto from 'node:crypto';
import type mongoose from 'mongoose';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from './app.js';
import { parseEnv } from './config/env.js';
import { loadStoreConfig } from './config/store-config.js';
import { createDatabaseManager } from './db/connection.js';
import { REDACT_PATHS, createLogger } from './logging/logger.js';
import { requireFeature } from './middleware/auth.js';
import type {
  AuthSessionRepository,
  AuthUserRepository,
  StoredSession,
  StoredUser,
} from './modules/auth/auth.service.js';
import { hashPassword, verifyPassword } from './modules/auth/password.js';

const testEnv = parseEnv({
  NODE_ENV: 'test',
  PORT: '4000',
  LOG_LEVEL: 'silent',
  CLIENT_ID: 'cosmetics',
  STORE_CONFIG_PATH: 'store-configs/cosmetics/store.config.json',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/ecommerce_cosmetics_test',
  CORS_ALLOWED_ORIGINS: 'http://localhost:5173,http://localhost:5174',
  COOKIE_SECURE: 'false',
  AUTH_RATE_LIMIT_MAX: '50',
});

const cosmeticsStoreConfig = loadStoreConfig('store-configs/cosmetics/store.config.json', 'cosmetics');
const silentLogger = createLogger('silent', 'test-backend');

function createInMemoryRepos() {
  const usersById = new Map<string, StoredUser>();
  const usersByEmail = new Map<string, StoredUser>();
  const sessionsByHash = new Map<string, StoredSession>();

  const usersRepo: AuthUserRepository = {
    async findByEmailWithPassword(email) {
      return usersByEmail.get(email) ?? null;
    },
    async findById(id) {
      return usersById.get(id) ?? null;
    },
    async create(input) {
      const user: StoredUser = { id: crypto.randomUUID(), ...input };
      usersById.set(user.id, user);
      usersByEmail.set(user.email, user);
      return user;
    },
    async markLogin() {
      // no-op for unit tests
    },
  };

  const sessionsRepo: AuthSessionRepository = {
    async create(input) {
      const session: StoredSession = { id: crypto.randomUUID(), ...input };
      sessionsByHash.set(session.tokenHash, session);
      return session;
    },
    async findActiveByTokenHash(tokenHash, now) {
      const s = sessionsByHash.get(tokenHash);
      if (!s || s.revokedAt || s.expiresAt <= now) return null;
      return s;
    },
    async revokeByTokenHash(tokenHash, revokedAt) {
      const s = sessionsByHash.get(tokenHash);
      if (s) s.revokedAt = revokedAt;
    },
    async touch(sessionId, at) {
      for (const s of sessionsByHash.values()) {
        if (s.id === sessionId) s.lastActiveAt = at;
      }
    },
  };

  return { usersRepo, sessionsRepo, usersByEmail };
}

function makeTestApp(options: { dbReady?: boolean; authRateLimitMax?: number } = {}) {
  const repos = createInMemoryRepos();
  const dbReady = options.dbReady ?? true;
  const app = createApp({
    env: options.authRateLimitMax
      ? { ...testEnv, AUTH_RATE_LIMIT_MAX: options.authRateLimitMax }
      : testEnv,
    storeConfig: cosmeticsStoreConfig,
    logger: silentLogger,
    db: {
      isReady: () => dbReady,
      getStatus: () => (dbReady ? 'connected' : 'disconnected'),
    },
    usersRepo: repos.usersRepo,
    sessionsRepo: repos.sessionsRepo,
  });
  return { app, ...repos };
}

describe('environment validation and logging', () => {
  it('validates clean test and production env configs', () => {
    expect(testEnv.CLIENT_ID).toBe('cosmetics');
    expect(testEnv.CORS_ALLOWED_ORIGINS).toEqual(['http://localhost:5173', 'http://localhost:5174']);

    const prod = parseEnv({
      NODE_ENV: 'production',
      CLIENT_ID: 'cosmetics',
      STORE_CONFIG_PATH: 'store-configs/cosmetics/store.config.json',
      MONGODB_URI: 'mongodb+srv://cluster.example.com/cosmetics_prod',
      CORS_ALLOWED_ORIGINS: 'https://shop.example.com,https://admin.example.com',
      COOKIE_SECURE: 'true',
      ALLOW_MOCK_PAYMENTS: 'false',
    });
    expect(prod.COOKIE_SECURE).toBe(true);
  });

  it('rejects wildcard CORS, insecure production cookies, mock payments in prod, and invalid mongo URI', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'development',
        CLIENT_ID: 'cosmetics',
        STORE_CONFIG_PATH: 'store-configs/cosmetics/store.config.json',
        MONGODB_URI: 'http://not-mongo',
        CORS_ALLOWED_ORIGINS: '*',
      }),
    ).toThrow(/Invalid environment configuration/);

    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        CLIENT_ID: 'cosmetics',
        STORE_CONFIG_PATH: 'store-configs/cosmetics/store.config.json',
        MONGODB_URI: 'mongodb+srv://cluster.example.com/cosmetics_prod',
        CORS_ALLOWED_ORIGINS: 'http://insecure.example.com',
        COOKIE_SECURE: 'false',
        ALLOW_MOCK_PAYMENTS: 'true',
      }),
    ).toThrow(/COOKIE_SECURE|https:\/\/|ALLOW_MOCK_PAYMENTS/);
  });

  it('redacts sensitive fields from structured logs', () => {
    expect(REDACT_PATHS).toContain('password');
    expect(REDACT_PATHS).toContain('passwordHash');
    expect(REDACT_PATHS).toContain('tokenHash');
    expect(REDACT_PATHS).toContain('req.headers.cookie');
    expect(REDACT_PATHS).toContain('MONGODB_URI');
  });
});

describe('database connection manager', () => {
  it('propagates connection failures and handles disconnect safely', async () => {
    const fakeMongoose = {
      connection: { readyState: 0, name: 'ecommerce_cosmetics_test' },
      connect: vi.fn().mockRejectedValue(new Error('ECONNREFUSED')),
      disconnect: vi.fn().mockResolvedValue(undefined),
    } as unknown as typeof mongoose;

    const db = createDatabaseManager(
      { uri: testEnv.MONGODB_URI, clientId: 'cosmetics' },
      silentLogger,
      fakeMongoose,
    );

    expect(db.isReady()).toBe(false);
    expect(db.getStatus()).toBe('disconnected');
    await expect(db.connect()).rejects.toThrow('ECONNREFUSED');
    await db.disconnect();
    expect(fakeMongoose.disconnect).not.toHaveBeenCalled();
  });
});

describe('health, security, CORS, store-config, and error handling', () => {
  it('serves /health/live and reflects DB readiness on /health/ready', async () => {
    const { app: readyApp } = makeTestApp({ dbReady: true });
    const live = await request(readyApp).get('/health/live');
    expect(live.status).toBe(200);
    expect(live.body.success).toBe(true);
    expect(live.headers['x-request-id']).toBeTruthy();
    expect(live.headers['x-powered-by']).toBeUndefined();
    expect(live.headers['x-content-type-options']).toBe('nosniff');

    const ready = await request(readyApp).get('/health/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.data.database).toBe('connected');

    const { app: downApp } = makeTestApp({ dbReady: false });
    const notReady = await request(downApp).get('/health/ready');
    expect(notReady.status).toBe(503);
    expect(notReady.body.success).toBe(false);
    expect(notReady.body.data.status).toBe('not_ready');
  });

  it('enforces explicit CORS allowlist', async () => {
    const { app } = makeTestApp();
    const allowed = await request(app)
      .get('/api/v1/store-config')
      .set('Origin', 'http://localhost:5173');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');

    const denied = await request(app)
      .get('/api/v1/store-config')
      .set('Origin', 'https://evil.example.com');
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns consistent JSON for 404 and malformed JSON body', async () => {
    const { app } = makeTestApp();
    const nf = await request(app).get('/api/v1/does-not-exist');
    expect(nf.status).toBe(404);
    expect(nf.body.success).toBe(false);
    expect(nf.body.error.code).toBe('NOT_FOUND');

    const badJson = await request(app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{broken');
    expect(badJson.status).toBe(400);
    expect(badJson.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('enforces requireFeature on backend', () => {
    const nextDisabled = vi.fn();
    requireFeature({ sizeGuide: false }, 'sizeGuide')({} as never, {} as never, nextDisabled);
    expect(nextDisabled.mock.calls[0]?.[0]).toMatchObject({
      statusCode: 403,
      code: 'FEATURE_DISABLED',
    });

    const nextEnabled = vi.fn();
    requireFeature({ wishlist: true }, 'wishlist')({} as never, {} as never, nextEnabled);
    expect(nextEnabled).toHaveBeenCalledWith();
  });
});

describe('Argon2id authentication and RBAC foundation', () => {
  it('hashes and verifies passwords using Argon2id', async () => {
    const hash = await hashPassword('StrongPass!2026');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(hash, 'StrongPass!2026')).toBe(true);
    expect(await verifyPassword(hash, 'WrongPass!2026')).toBe(false);
  });

  it('handles register, login, HttpOnly cookie session, RBAC, CSRF logout, and revocation', async () => {
    const { app, usersByEmail } = makeTestApp();
    const agent = request.agent(app);

    const reg = await agent.post('/api/v1/auth/register').send({
      email: 'Buyer@Example.com',
      password: 'StrongPassword123!',
      firstName: 'Asha',
      lastName: 'Patel',
      role: 'admin', // Must be ignored; self-registration always assigns customer
    });

    expect(reg.status).toBe(201);
    expect(reg.body.data.user.email).toBe('buyer@example.com');
    expect(reg.body.data.user.role).toBe('customer');
    expect(reg.body.data.user.passwordHash).toBeUndefined();
    const csrfToken = reg.body.data.csrfToken as string;
    const setCookies = reg.headers['set-cookie'] as unknown as string[];
    expect(setCookies.some((c) => c.startsWith('platform_session=') && c.includes('HttpOnly'))).toBe(true);

    // Duplicate email blocked
    const dup = await request(app).post('/api/v1/auth/register').send({
      email: 'buyer@example.com',
      password: 'StrongPassword123!',
      firstName: 'Dup',
      lastName: 'User',
    });
    expect(dup.status).toBe(409);

    // Authenticated /me works; RBAC denies customer from admin permission route
    const me = await agent.get('/api/v1/users/me');
    expect(me.status).toBe(200);
    expect(me.body.data.passwordHash).toBeUndefined();

    const deniedRbac = await agent.get('/api/v1/users/access-check');
    expect(deniedRbac.status).toBe(403);

    // Promote stored user to admin and verify RBAC allows
    usersByEmail.get('buyer@example.com')!.role = 'admin';
    const allowedRbac = await agent.get('/api/v1/users/access-check');
    expect(allowedRbac.status).toBe(200);
    expect(allowedRbac.body.data.authorized).toBe(true);

    // Logout without CSRF token blocked
    const logoutNoCsrf = await agent.post('/api/v1/auth/logout');
    expect(logoutNoCsrf.status).toBe(403);

    // Logout with matching CSRF token succeeds and revokes session
    const logoutOk = await agent.post('/api/v1/auth/logout').set('X-CSRF-Token', csrfToken);
    expect(logoutOk.status).toBe(200);

    const afterLogout = await agent.get('/api/v1/auth/me');
    expect(afterLogout.status).toBe(401);

    // Login fails on wrong password, succeeds on valid password
    const badLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'buyer@example.com',
      password: 'WrongPassword!',
    });
    expect(badLogin.status).toBe(401);

    const okLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'buyer@example.com',
      password: 'StrongPassword123!',
    });
    expect(okLogin.status).toBe(200);
  });

  it('rate limits excessive authentication attempts', async () => {
    const { app } = makeTestApp({ authRateLimitMax: 2 });
    const r1 = await request(app).post('/api/v1/auth/login').send({
      email: 'a@example.com',
      password: 'wrong',
    });
    const r2 = await request(app).post('/api/v1/auth/login').send({
      email: 'a@example.com',
      password: 'wrong',
    });
    const r3 = await request(app).post('/api/v1/auth/login').send({
      email: 'a@example.com',
      password: 'wrong',
    });
    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(429);
    expect(r3.body.error.code).toBe('RATE_LIMITED');
  });
});
