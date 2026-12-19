import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type {
  Category,
  InventoryMovementRecord,
  InventoryRecord,
  InventoryReservation,
} from '@platform/shared-types';
import {
  createUnconfiguredImageStorageAdapter,
  validateImageMetadata,
} from './adapters/storage/image-storage.adapter.js';
import { createApp } from './app.js';
import { parseEnv } from './config/env.js';
import { loadStoreConfig } from './config/store-config.js';
import { CategoryModel } from './db/models/category.model.js';
import { InventoryModel } from './db/models/inventory.model.js';
import { InventoryMovementModel } from './db/models/inventory-movement.model.js';
import { ProductModel } from './db/models/product.model.js';
import { StockReservationModel } from './db/models/stock-reservation.model.js';
import { createLogger } from './logging/logger.js';
import type {
  AuthSessionRepository,
  AuthUserRepository,
  StoredSession,
  StoredUser,
} from './modules/auth/auth.service.js';
import type { CategoryRepository } from './modules/categories/categories.repository.js';
import { createCategoryService } from './modules/categories/categories.service.js';
import { seedCategoriesFromStoreConfig } from './modules/categories/cosmetics-categories.seed.js';
import type { InventoryRepository } from './modules/inventory/inventory.repository.js';
import type { ProductEntity, ProductRepository } from './modules/products/products.repository.js';
import { createProductService } from './modules/products/products.service.js';

const testEnv = parseEnv({
  NODE_ENV: 'test',
  PORT: '4000',
  LOG_LEVEL: 'silent',
  CLIENT_ID: 'cosmetics',
  STORE_CONFIG_PATH: 'store-configs/cosmetics/store.config.json',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/ecommerce_cosmetics_test',
  CORS_ALLOWED_ORIGINS: 'http://localhost:5173',
  COOKIE_SECURE: 'false',
  AUTH_RATE_LIMIT_MAX: '50',
});

const cosmeticsStoreConfig = loadStoreConfig('store-configs/cosmetics/store.config.json', 'cosmetics');
const silentLogger = createLogger('silent', 'phase4-test');

function createPhase4MemoryRepos() {
  const usersById = new Map<string, StoredUser>();
  const usersByEmail = new Map<string, StoredUser>();
  const sessionsByHash = new Map<string, StoredSession>();
  const categories = new Map<string, Category>();
  const products = new Map<string, ProductEntity>();
  const inventories = new Map<string, InventoryRecord>();
  const movements: InventoryMovementRecord[] = [];
  const reservations = new Map<string, InventoryReservation>();

  const usersRepo: AuthUserRepository = {
    async findByEmailWithPassword(email) {
      return usersByEmail.get(email) ?? null;
    },
    async findById(id) {
      return usersById.get(id) ?? null;
    },
    async create(input) {
      const u: StoredUser = { id: crypto.randomUUID(), ...input };
      usersById.set(u.id, u);
      usersByEmail.set(u.email, u);
      return u;
    },
    async markLogin() {},
  };

  const sessionsRepo: AuthSessionRepository = {
    async create(input) {
      const s: StoredSession = { id: crypto.randomUUID(), ...input };
      sessionsByHash.set(s.tokenHash, s);
      return s;
    },
    async findActiveByTokenHash(hash, now) {
      const s = sessionsByHash.get(hash);
      return s && !s.revokedAt && s.expiresAt > now ? s : null;
    },
    async revokeByTokenHash(hash, at) {
      const s = sessionsByHash.get(hash);
      if (s) s.revokedAt = at;
    },
    async touch() {},
  };

  const categoriesRepo: CategoryRepository = {
    async findAll() {
      return [...categories.values()];
    },
    async findById(id) {
      return categories.get(id) ?? null;
    },
    async findBySlug(slug) {
      return [...categories.values()].find((c) => c.slug === slug.toLowerCase()) ?? null;
    },
    async create(input) {
      const now = new Date().toISOString();
      const cat: Category = { id: crypto.randomUUID(), ...input, createdAt: now, updatedAt: now };
      categories.set(cat.id, cat);
      return cat;
    },
    async update(id, patch) {
      const cur = categories.get(id);
      if (!cur) return null;
      const next: Category = { ...cur, ...patch, updatedAt: new Date().toISOString() };
      categories.set(id, next);
      return next;
    },
  };

  const productsRepo: ProductRepository = {
    async findMany(filter) {
      let list = [...products.values()];
      if (filter.categorySlug) list = list.filter((p) => p.categorySlug === filter.categorySlug);
      if (filter.brandId) list = list.filter((p) => p.brandId === filter.brandId);
      if (filter.status) list = list.filter((p) => p.status === filter.status);
      if (filter.publicationStatus) {
        list = list.filter((p) => p.publicationStatus === filter.publicationStatus);
      }
      if (filter.inStockOnly) list = list.filter((p) => p.stock > 0);
      if (filter.search) {
        const q = filter.search.toLowerCase();
        list = list.filter((p) => p.name.toLowerCase().includes(q));
      }
      const totalItems = list.length;
      const start = (filter.page - 1) * filter.limit;
      const items = list.slice(start, start + filter.limit);
      const totalPages = Math.max(1, Math.ceil(totalItems / filter.limit));
      return {
        items,
        pagination: {
          page: filter.page,
          limit: filter.limit,
          totalItems,
          totalPages,
          hasNextPage: filter.page < totalPages,
          hasPrevPage: filter.page > 1,
        },
      };
    },
    async findById(id) {
      return products.get(id) ?? null;
    },
    async findBySlug(slug) {
      return [...products.values()].find((p) => p.slug === slug.toLowerCase()) ?? null;
    },
    async findBySku(sku) {
      return (
        [...products.values()].find(
          (p) => p.sku === sku || p.variants.some((v) => v.sku === sku),
        ) ?? null
      );
    },
    async create(input) {
      const now = new Date().toISOString();
      const prod: ProductEntity = { id: crypto.randomUUID(), ...input, createdAt: now, updatedAt: now };
      products.set(prod.id, prod);
      return prod;
    },
    async update(id, patch) {
      const cur = products.get(id);
      if (!cur) return null;
      const next: ProductEntity = { ...cur, ...patch, updatedAt: new Date().toISOString() };
      products.set(id, next);
      return next;
    },
  };

  // Synchronous single-threaded atomic checks mirror MongoDB $expr write locks
  const inventoryRepo: InventoryRepository = {
    async findBySku(sku) {
      return inventories.get(sku) ?? null;
    },
    async ensureSku(input) {
      const existing = inventories.get(input.sku);
      if (existing) return existing;
      const rec: InventoryRecord = {
        sku: input.sku,
        productId: input.productId,
        variantId: input.variantId,
        onHand: 0,
        reserved: 0,
        lowStockThreshold: input.lowStockThreshold ?? 5,
        updatedAt: new Date().toISOString(),
      };
      inventories.set(input.sku, rec);
      return rec;
    },
    async adjustOnHandAtomic({ sku, deltaOnHand, lowStockThreshold }) {
      const cur = inventories.get(sku);
      if (!cur) return null;
      const nextOnHand = cur.onHand + deltaOnHand;
      if (nextOnHand < 0 || nextOnHand - cur.reserved < 0) return null;
      const next: InventoryRecord = {
        ...cur,
        onHand: nextOnHand,
        ...(lowStockThreshold !== undefined ? { lowStockThreshold } : {}),
        updatedAt: new Date().toISOString(),
      };
      inventories.set(sku, next);
      return next;
    },
    async reserveStockAtomic(sku, quantity) {
      const cur = inventories.get(sku);
      if (!cur || cur.onHand - cur.reserved < quantity) return null;
      const next: InventoryRecord = {
        ...cur,
        reserved: cur.reserved + quantity,
        updatedAt: new Date().toISOString(),
      };
      inventories.set(sku, next);
      return next;
    },
    async releaseReservedAtomic(sku, quantity) {
      const cur = inventories.get(sku);
      if (!cur || cur.reserved < quantity) return null;
      const next: InventoryRecord = {
        ...cur,
        reserved: cur.reserved - quantity,
        updatedAt: new Date().toISOString(),
      };
      inventories.set(sku, next);
      return next;
    },
    async commitReservedAtomic(sku, quantity) {
      const cur = inventories.get(sku);
      if (!cur || cur.onHand < quantity || cur.reserved < quantity) return null;
      const next: InventoryRecord = {
        ...cur,
        onHand: cur.onHand - quantity,
        reserved: cur.reserved - quantity,
        updatedAt: new Date().toISOString(),
      };
      inventories.set(sku, next);
      return next;
    },
    async recordMovement(input) {
      const mov: InventoryMovementRecord = {
        id: crypto.randomUUID(),
        ...input,
        createdAt: new Date().toISOString(),
      };
      movements.push(mov);
      return mov;
    },
    async listMovementsBySku(sku, limit = 50) {
      return movements.filter((m) => m.sku === sku).slice(-limit).reverse();
    },
    async createReservation(input) {
      const resv: InventoryReservation = { id: crypto.randomUUID(), ...input };
      reservations.set(resv.id, resv);
      return resv;
    },
    async findReservationById(id) {
      return reservations.get(id) ?? null;
    },
    async transitionReservationStatus(id, from, to, timestampIso) {
      const resv = reservations.get(id);
      if (!resv || resv.status !== from) return null;
      const next: InventoryReservation = {
        ...resv,
        status: to,
        ...(to === 'committed' ? { committedAt: timestampIso } : {}),
        ...(to === 'released' || to === 'expired' ? { releasedAt: timestampIso } : {}),
      };
      reservations.set(id, next);
      return next;
    },
    async findExpiredActiveReservations(nowIso, sku) {
      return [...reservations.values()].filter(
        (r) => r.status === 'active' && r.expiresAt <= nowIso && (!sku || r.sku === sku),
      );
    },
  };

  return {
    usersRepo,
    sessionsRepo,
    usersByEmail,
    categoriesRepo,
    productsRepo,
    inventoryRepo,
  };
}

function setupApp(now?: () => Date) {
  const repos = createPhase4MemoryRepos();
  const app = createApp({
    env: testEnv,
    storeConfig: cosmeticsStoreConfig,
    logger: silentLogger,
    db: { isReady: () => true, getStatus: () => 'connected' },
    ...repos,
    now,
  });
  return { app, ...repos };
}

async function loginAs(
  app: ReturnType<typeof createApp>,
  usersByEmail: Map<string, StoredUser>,
  email: string,
  role: StoredUser['role'],
) {
  const agent = request.agent(app);
  const reg = await agent.post('/api/v1/auth/register').send({
    email,
    password: 'StrongPassword123!',
    firstName: 'Test',
    lastName: role,
  });
  usersByEmail.get(email)!.role = role;
  return { agent, csrf: reg.body.data.csrfToken as string };
}

describe('Phase 4 Mongoose models & image storage abstraction (offline)', () => {
  it('defines unique, sparse, and query indexes on Phase 4 models', () => {
    const prodIndexes = ProductModel.schema.indexes();
    expect(
      prodIndexes.some(
        ([fields, opts]) => fields['variants.sku'] === 1 && opts?.unique === true && opts?.sparse === true,
      ),
    ).toBe(true);
    expect(prodIndexes.some(([fields]) => fields.publicationStatus === 1 && fields.status === 1)).toBe(
      true,
    );

    const catSlug = CategoryModel.schema.path('slug') as unknown as { options?: { unique?: boolean } };
    expect(catSlug.options?.unique).toBe(true);

    const invSku = InventoryModel.schema.path('sku') as unknown as { options?: { unique?: boolean } };
    expect(invSku.options?.unique).toBe(true);

    expect(InventoryMovementModel.schema.get('strict')).toBe(true);
    expect(StockReservationModel.schema.indexes().some(([f]) => f.sku === 1 && f.status === 1)).toBe(true);
  });

  it('validates image metadata rules and does not fake unconfigured storage uploads', async () => {
    expect(
      validateImageMetadata({
        url: '/assets/product.webp',
        alt: 'Serum bottle',
        mimeType: 'image/webp',
        sizeBytes: 250_000,
        width: 1000,
        height: 1000,
      }).valid,
    ).toBe(true);

    expect(
      validateImageMetadata({
        url: '/assets/bad.svg',
        alt: 'SVG',
        mimeType: 'image/svg+xml',
        sizeBytes: 1000,
      }).valid,
    ).toBe(false);

    const adapter = createUnconfiguredImageStorageAdapter();
    expect(adapter.provider).toBe('unconfigured');
    expect(() => adapter.getPublicUrl('clients/cosmetics/img1')).toThrow(/not configured/);
    await expect(adapter.deleteAsset('clients/cosmetics/img1')).rejects.toThrow(/not configured/);
  });
});

describe('Phase 4 Categories, Products & Generic Reusability API', () => {
  it('seeds the 6 core Cosmetics categories idempotently', async () => {
    const { categoriesRepo } = createPhase4MemoryRepos();
    const service = createCategoryService({ categoriesRepo, storeConfig: cosmeticsStoreConfig });

    const first = await seedCategoriesFromStoreConfig(service, cosmeticsStoreConfig);
    expect(first.created).toEqual([
      'hair-care',
      'face-care',
      'skin-care',
      'body-care',
      'makeup',
      'beauty-essentials',
    ]);
    const second = await seedCategoriesFromStoreConfig(service, cosmeticsStoreConfig);
    expect(second.created).toEqual([]);
    expect(second.skipped.length).toBe(6);
  });

  it('enforces RBAC, prevents circular categories, rejects duplicate SKUs, and filters public reads', async () => {
    const { app, usersByEmail } = setupApp();
    const customer = await loginAs(app, usersByEmail, 'buyer@example.com', 'customer');
    const admin = await loginAs(app, usersByEmail, 'admin@example.com', 'admin');

    // Customer forbidden from creating category
    const custCat = await customer.agent
      .post('/api/v1/categories')
      .set('X-CSRF-Token', customer.csrf)
      .send({ slug: 'skin-care', name: 'Skin Care', attributeKeys: ['skinType'] });
    expect(custCat.status).toBe(403);

    // Admin creates parent & child category
    const parentRes = await admin.agent
      .post('/api/v1/categories')
      .set('X-CSRF-Token', admin.csrf)
      .send({ slug: 'skin-care', name: 'Skin Care', attributeKeys: ['skinType', 'volume'] });
    expect(parentRes.status).toBe(201);
    const parentId = parentRes.body.data.id as string;

    const childRes = await admin.agent
      .post('/api/v1/categories')
      .set('X-CSRF-Token', admin.csrf)
      .send({
        slug: 'serums',
        name: 'Serums',
        parentId,
        attributeKeys: ['skinType', 'volume'],
      });
    expect(childRes.status).toBe(201);
    const childId = childRes.body.data.id as string;

    // Circular update parent -> child blocked
    const cycleRes = await admin.agent
      .patch(`/api/v1/categories/${parentId}`)
      .set('X-CSRF-Token', admin.csrf)
      .send({ parentId: childId });
    expect(cycleRes.status).toBe(400);

    // Hierarchy endpoint returns nested tree
    const treeRes = await request(app).get('/api/v1/categories/hierarchy');
    expect(treeRes.status).toBe(200);
    expect(treeRes.body.data[0].children[0].slug).toBe('serums');

    // Duplicate slug blocked
    const dupCat = await admin.agent
      .post('/api/v1/categories')
      .set('X-CSRF-Token', admin.csrf)
      .send({ slug: 'skin-care', name: 'Dup' });
    expect(dupCat.status).toBe(409);

    // Invalid cosmetics attribute rejected
    const badAttr = await admin.agent
      .post('/api/v1/products')
      .set('X-CSRF-Token', admin.csrf)
      .send({
        name: 'Bad Serum',
        slug: 'bad-serum',
        description: 'Desc',
        brandId: 'b1',
        categoryId: parentId,
        categorySlug: 'skin-care',
        sku: 'BAD-1',
        basePrice: { amountMinor: 100000, currency: 'INR' },
        attributes: { skinType: ['invalid-type'] },
      });
    expect(badAttr.status).toBe(400);

    // Admin creates valid draft product with variants
    const prodRes = await admin.agent
      .post('/api/v1/products')
      .set('X-CSRF-Token', admin.csrf)
      .send({
        name: 'Botanical Essence Serum',
        slug: 'botanical-essence-serum',
        description: 'Daily hydrating serum.',
        brandId: 'brand-1',
        categoryId: parentId,
        categorySlug: 'skin-care',
        sku: 'BES-BASE',
        basePrice: { amountMinor: 199900, currency: 'INR' },
        stock: 15,
        attributes: { skinType: ['dry', 'normal'], volume: '30ml' },
        variants: [
          {
            id: 'v1',
            sku: 'BES-30ML',
            name: '30 ml',
            optionValues: { volume: '30ml' },
            price: { amountMinor: 199900, currency: 'INR' },
            stock: 15,
            reservedStock: 4,
            images: [],
            active: true,
          },
        ],
      });
    expect(prodRes.status).toBe(201);
    const productId = prodRes.body.data.id as string;

    // Duplicate SKU across another product blocked
    const dupSku = await admin.agent
      .post('/api/v1/products')
      .set('X-CSRF-Token', admin.csrf)
      .send({
        name: 'Another Serum',
        slug: 'another-serum',
        description: 'Desc',
        brandId: 'brand-1',
        categoryId: parentId,
        categorySlug: 'skin-care',
        sku: 'BES-30ML',
        basePrice: { amountMinor: 150000, currency: 'INR' },
        attributes: {},
      });
    expect(dupSku.status).toBe(409);

    // Draft product is NOT visible on public routes
    const draftList = await request(app).get('/api/v1/products?categorySlug=skin-care&inStockOnly=true');
    expect(draftList.status).toBe(200);
    expect(draftList.body.data.items).toHaveLength(0);

    const draftSlug = await request(app).get('/api/v1/products/slug/botanical-essence-serum');
    expect(draftSlug.status).toBe(404);

    // Publish + activate product
    const pubRes = await admin.agent
      .patch(`/api/v1/products/${productId}/status`)
      .set('X-CSRF-Token', admin.csrf)
      .send({ publicationStatus: 'published', status: 'active' });
    expect(pubRes.status).toBe(200);

    // Public read succeeds (tests Express 5 req.validated.query!) and hides reservedStock
    const pubList = await request(app).get(
      '/api/v1/products?categorySlug=skin-care&inStockOnly=true&page=1&limit=10',
    );
    expect(pubList.status).toBe(200);
    expect(pubList.body.data.items).toHaveLength(1);
    expect(pubList.body.data.items[0].variants[0].reservedStock).toBeUndefined();
  });

  it('supports a future Electronics vertical with the same generic ProductService', async () => {
    const { categoriesRepo, productsRepo } = createPhase4MemoryRepos();
    const electronicsConfig = {
      attributeDefinitions: [
        { key: 'model', label: 'Model', type: 'text' as const, required: true },
        { key: 'warranty', label: 'Warranty', type: 'text' as const },
      ],
    };
    const catSvc = createCategoryService({ categoriesRepo, storeConfig: electronicsConfig });
    const prodSvc = createProductService({ productsRepo, categoriesRepo, storeConfig: electronicsConfig });

    const cat = await catSvc.createCategory({
      slug: 'audio',
      name: 'Audio',
      attributeKeys: ['model', 'warranty'],
      order: 0,
      active: true,
    });
    const prod = await prodSvc.createProduct({
      name: 'Wireless Headphones',
      slug: 'wireless-headphones',
      description: 'Noise-isolating headphones.',
      brandId: 'brand-audio',
      categoryId: cat.id,
      categorySlug: 'audio',
      sku: 'WH-400',
      basePrice: { amountMinor: 999900, currency: 'INR' },
      images: [],
      variants: [],
      stock: 5,
      attributes: { model: 'WH-400', warranty: '12 months' },
      tags: ['audio'],
      status: 'active',
      publicationStatus: 'published',
    });
    expect(prod.attributes.model).toBe('WH-400');
  });
});

describe('Phase 4 Inventory lifecycle, expiry, and concurrency prevention', () => {
  it('enforces inventory permissions, prevents overselling concurrently, commits & expires reservations', async () => {
    let clock = new Date('2026-06-01T10:00:00.000Z');
    const { app, usersByEmail } = setupApp(() => clock);
    const customer = await loginAs(app, usersByEmail, 'cust@example.com', 'customer');
    const admin = await loginAs(app, usersByEmail, 'invadmin@example.com', 'admin');

    // Public/customer cannot read or mutate inventory
    expect((await request(app).get('/api/v1/inventory/SKU-CONC')).status).toBe(401);
    expect((await customer.agent.get('/api/v1/inventory/SKU-CONC')).status).toBe(403);

    // Initialize 3 units
    const initRes = await admin.agent
      .post('/api/v1/inventory/adjust')
      .set('X-CSRF-Token', admin.csrf)
      .send({
        sku: 'SKU-CONC',
        productId: 'prod-1',
        deltaOnHand: 3,
        type: 'initial_stock',
        reason: 'Initial warehouse receipt',
      });
    expect(initRes.status).toBe(200);
    expect(initRes.body.data.inventory.available).toBe(3);

    // Invalid sign rejected
    const badAdj = await admin.agent
      .post('/api/v1/inventory/adjust')
      .set('X-CSRF-Token', admin.csrf)
      .send({
        sku: 'SKU-CONC',
        deltaOnHand: 2,
        type: 'damage_writeoff',
        reason: 'Broken bottle',
      });
    expect(badAdj.status).toBe(400);

    // 10 concurrent reservations for qty 1 when only 3 are available -> exactly 3 win!
    const attempts = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        admin.agent
          .post('/api/v1/inventory/reserve')
          .set('X-CSRF-Token', admin.csrf)
          .send({
            sku: 'SKU-CONC',
            quantity: 1,
            orderId: `ord-${idx}`,
            ttlMinutes: 15,
          }),
      ),
    );
    const winners = attempts.filter((r) => r.status === 201);
    const losers = attempts.filter((r) => r.status === 409);
    expect(winners).toHaveLength(3);
    expect(losers).toHaveLength(7);

    // Cannot reduce onHand below reserved
    const oversellAdj = await admin.agent
      .post('/api/v1/inventory/adjust')
      .set('X-CSRF-Token', admin.csrf)
      .send({
        sku: 'SKU-CONC',
        deltaOnHand: -1,
        type: 'manual_adjustment',
        reason: 'Shrinkage',
      });
    expect(oversellAdj.status).toBe(409);

    // Commit 1st reservation (simulating confirmed payment) -> onHand=2, reserved=2, available=0
    const resv1 = winners[0]!.body.data.reservation.id as string;
    const commitRes = await admin.agent
      .post('/api/v1/inventory/commit')
      .set('X-CSRF-Token', admin.csrf)
      .send({ reservationId: resv1, reason: 'Payment captured' });
    expect(commitRes.status).toBe(200);
    expect(commitRes.body.data.inventory).toMatchObject({ onHand: 2, reserved: 2, available: 0 });

    // Release 2nd reservation -> onHand=2, reserved=1, available=1
    const resv2 = winners[1]!.body.data.reservation.id as string;
    const releaseRes = await admin.agent
      .post('/api/v1/inventory/release')
      .set('X-CSRF-Token', admin.csrf)
      .send({ reservationId: resv2, reason: 'Order cancelled' });
    expect(releaseRes.status).toBe(200);
    expect(releaseRes.body.data.inventory).toMatchObject({ onHand: 2, reserved: 1, available: 1 });

    // Advance clock past TTL -> 3rd reservation expires automatically on lookup
    clock = new Date('2026-06-01T10:20:00.000Z');
    const finalLookup = await admin.agent.get('/api/v1/inventory/SKU-CONC');
    expect(finalLookup.status).toBe(200);
    expect(finalLookup.body.data.inventory).toMatchObject({ onHand: 2, reserved: 0, available: 2 });
    expect(finalLookup.body.data.movements.length).toBeGreaterThanOrEqual(6);
  });
});
