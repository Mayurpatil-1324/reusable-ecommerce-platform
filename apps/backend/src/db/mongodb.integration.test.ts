import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { parseEnv } from '../config/env.js';
import { loadStoreConfig } from '../config/store-config.js';
import { createLogger } from '../logging/logger.js';
import { createDatabaseManager } from './connection.js';
import { RoleModel } from './models/role.model.js';
import { SchemaMigrationModel } from './models/schema-migration.model.js';
import { SessionModel } from './models/session.model.js';
import { UserModel } from './models/user.model.js';

describe('Mongoose schema definitions & security invariants (offline)', () => {
  it('marks passwordHash and tokenHash as select: false and strips them in toJSON', () => {
    const userPwdPath = UserModel.schema.path('passwordHash') as unknown as {
      options?: { select?: boolean };
    };
    const sessionTokenPath = SessionModel.schema.path('tokenHash') as unknown as {
      options?: { select?: boolean };
    };

    expect(userPwdPath.options?.select).toBe(false);
    expect(sessionTokenPath.options?.select).toBe(false);

    const userDoc = new UserModel({
      email: 'verify@example.com',
      passwordHash: '$argon2id$dummy',
      firstName: 'Test',
      lastName: 'User',
    });
    const userJson = userDoc.toJSON() as Record<string, unknown>;
    expect(userJson.passwordHash).toBeUndefined();
    expect(userJson._id).toBeUndefined();
    expect(userJson.schemaDocVersion).toBeUndefined();
    expect(userJson.id).toBeDefined();

    const sessionDoc = new SessionModel({
      userId: userDoc._id,
      tokenHash: 'sha256-dummy',
      csrfToken: 'csrf-dummy',
      expiresAt: new Date(Date.now() + 60_000),
    });
    const sessionJson = sessionDoc.toJSON() as Record<string, unknown>;
    expect(sessionJson.tokenHash).toBeUndefined();
    expect(sessionJson._id).toBeUndefined();
  });

  it('defines TTL index on Session.expiresAt and unique indexes on core identity fields', () => {
    const sessionIndexes = SessionModel.schema.indexes();
    const ttlIndex = sessionIndexes.find(
      ([fields, options]) => fields.expiresAt === 1 && options?.expireAfterSeconds === 0,
    );
    expect(ttlIndex).toBeTruthy();

    const userEmailPath = UserModel.schema.path('email') as unknown as {
      options?: { unique?: boolean; lowercase?: boolean };
    };
    expect(userEmailPath.options?.unique).toBe(true);
    expect(userEmailPath.options?.lowercase).toBe(true);

    const roleNamePath = RoleModel.schema.path('name') as unknown as {
      options?: { unique?: boolean };
    };
    expect(roleNamePath.options?.unique).toBe(true);

    const migVersionPath = SchemaMigrationModel.schema.path('version') as unknown as {
      options?: { unique?: boolean };
    };
    expect(migVersionPath.options?.unique).toBe(true);
  });

  it('enforces strict schema mode across all Phase 3 models', () => {
    for (const model of [UserModel, SessionModel, RoleModel, SchemaMigrationModel]) {
      expect(model.schema.get('strict')).toBe(true);
      expect(model.schema.get('timestamps')).toBe(true);
    }
  });
});

const TEST_MONGODB_URI = process.env.TEST_MONGODB_URI;

/**
 * Isolated live MongoDB integration suite.
 * Runs ONLY when TEST_MONGODB_URI is explicitly provided (never uses production credentials).
 */
describe.skipIf(!TEST_MONGODB_URI)('MongoDB live integration tests', () => {
  const logger = createLogger('silent', 'mongo-integration-test');
  const testDbName = `ecommerce_test_${Date.now()}`;
  const db = createDatabaseManager(
    {
      uri: TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27017/unused',
      dbName: testDbName,
      clientId: 'cosmetics',
      autoIndex: true,
    },
    logger,
    mongoose,
  );

  beforeAll(async () => {
    await db.connect();
    await Promise.all([UserModel.syncIndexes(), SessionModel.syncIndexes()]);
  });

  afterAll(async () => {
    if (db.isReady()) {
      await db.connection.dropDatabase();
    }
    await db.disconnect();
  });

  it('persists users/sessions cleanly, excludes secrets from default queries, and runs auth E2E', async () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      CLIENT_ID: 'cosmetics',
      STORE_CONFIG_PATH: 'store-configs/cosmetics/store.config.json',
      MONGODB_URI: TEST_MONGODB_URI,
      MONGODB_DB_NAME: testDbName,
      CORS_ALLOWED_ORIGINS: 'http://localhost:5173',
      COOKIE_SECURE: 'false',
      LOG_LEVEL: 'silent',
    });
    const storeConfig = loadStoreConfig(env.STORE_CONFIG_PATH, env.CLIENT_ID);
    const app = createApp({ env, storeConfig, logger, db });
    const agent = request.agent(app);

    const reg = await agent.post('/api/v1/auth/register').send({
      email: 'mongo-test@example.com',
      password: 'IntegrationPassword123!',
      firstName: 'Mongo',
      lastName: 'Tester',
    });
    expect(reg.status).toBe(201);

    const rawUser = await UserModel.findOne({ email: 'mongo-test@example.com' }).lean();
    expect(rawUser).not.toBeNull();
    expect((rawUser as Record<string, unknown>).passwordHash).toBeUndefined();

    const rawSession = await SessionModel.findOne({ userId: rawUser!._id }).lean();
    expect(rawSession).not.toBeNull();
    expect((rawSession as Record<string, unknown>).tokenHash).toBeUndefined();

    const indexes = await SessionModel.collection.indexes();
    expect(indexes.some((idx) => idx.key.expiresAt === 1 && idx.expireAfterSeconds === 0)).toBe(true);

    const me = await agent.get('/api/v1/users/me');
    expect(me.status).toBe(200);
    expect(me.body.data.email).toBe('mongo-test@example.com');

    const csrfToken = reg.body.data.csrfToken as string;
    const logout = await agent.post('/api/v1/auth/logout').set('X-CSRF-Token', csrfToken);
    expect(logout.status).toBe(200);

    const afterLogout = await agent.get('/api/v1/auth/me');
    expect(afterLogout.status).toBe(401);
  });
});
