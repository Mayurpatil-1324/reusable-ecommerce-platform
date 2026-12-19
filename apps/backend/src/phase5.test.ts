import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type {
  Category,
  InventoryMovementRecord,
  InventoryRecord,
  InventoryReservation,
  OrderWithReservations,
  PaymentRecord,
  ShipmentRecord,
  Wishlist,
} from '@platform/shared-types';
import { createRazorpayAdapter } from './adapters/payments/payment-provider.adapter.js';
import { createApp } from './app.js';
import { parseEnv } from './config/env.js';
import { loadStoreConfig } from './config/store-config.js';
import { CartModel } from './db/models/cart.model.js';
import { CouponModel } from './db/models/coupon.model.js';
import { OrderModel } from './db/models/order.model.js';
import { PaymentModel } from './db/models/payment.model.js';
import { ShipmentModel } from './db/models/shipment.model.js';
import { WishlistModel } from './db/models/wishlist.model.js';
import { createLogger } from './logging/logger.js';
import type {
  AuthSessionRepository,
  AuthUserRepository,
  StoredSession,
  StoredUser,
} from './modules/auth/auth.service.js';
import type { CartRepository, StoredCart } from './modules/cart/cart.repository.js';
import type { CategoryRepository } from './modules/categories/categories.repository.js';
import type { CouponRepository, StoredCoupon } from './modules/coupons/coupons.repository.js';
import type { InventoryRepository } from './modules/inventory/inventory.repository.js';
import type {
  OrderRepository,
  PaymentRepository,
  ShipmentRepository,
} from './modules/orders/orders.repository.js';
import type { ProductEntity, ProductRepository } from './modules/products/products.repository.js';
import { createProductService } from './modules/products/products.service.js';
import type { WishlistRepository } from './modules/wishlist/wishlist.repository.js';

const MOCK_WEBHOOK_SECRET = 'mock_wh_test_secret_123';
const RAZORPAY_WEBHOOK_SECRET = 'rzp_wh_test_secret_456';

const testEnv = parseEnv({
  NODE_ENV: 'test',
  PORT: '4000',
  LOG_LEVEL: 'silent',
  CLIENT_ID: 'cosmetics',
  STORE_CONFIG_PATH: 'store-configs/cosmetics/store.config.json',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/ecommerce_cosmetics_test',
  CORS_ALLOWED_ORIGINS: 'http://localhost:5173',
  COOKIE_SECURE: 'false',
  ALLOW_MOCK_PAYMENTS: 'true',
  MOCK_WEBHOOK_SECRET,
  RAZORPAY_WEBHOOK_SECRET,
  AUTH_RATE_LIMIT_MAX: '100',
});

const cosmeticsStoreConfig = loadStoreConfig('store-configs/cosmetics/store.config.json', 'cosmetics');
const silentLogger = createLogger('silent', 'phase5-test');

const sampleAddress = {
  id: 'addr-1',
  fullName: 'Asha Patel',
  phone: '+919999900000',
  line1: '12 Botanical Lane',
  city: 'Mumbai',
  state: 'Maharashtra',
  postalCode: '400001',
  countryCode: 'IN',
};

function createPhase5Repos() {
  const usersById = new Map<string, StoredUser>();
  const usersByEmail = new Map<string, StoredUser>();
  const sessionsByHash = new Map<string, StoredSession>();
  const categories = new Map<string, Category>();
  const products = new Map<string, ProductEntity>();
  const inventories = new Map<string, InventoryRecord>();
  const movements: InventoryMovementRecord[] = [];
  const reservations = new Map<string, InventoryReservation>();
  const coupons = new Map<string, StoredCoupon>();
  const carts = new Map<string, StoredCart>();
  const wishlists = new Map<string, Wishlist>();
  const orders = new Map<string, OrderWithReservations>();
  const payments = new Map<string, PaymentRecord>();
  const shipments = new Map<string, ShipmentRecord>();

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
      const cat: Category = { id: crypto.randomUUID(), ...input };
      categories.set(cat.id, cat);
      return cat;
    },
    async update(id, patch) {
      const cur = categories.get(id);
      if (!cur) return null;
      const next = { ...cur, ...patch };
      categories.set(id, next);
      return next;
    },
  };

  const productsRepo: ProductRepository = {
    async findMany(filter) {
      const items = [...products.values()].filter(
        (p) =>
          (!filter.publicationStatus || p.publicationStatus === filter.publicationStatus) &&
          (!filter.status || p.status === filter.status),
      );
      return {
        items,
        pagination: {
          page: filter.page,
          limit: filter.limit,
          totalItems: items.length,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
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
        [...products.values()].find((p) => p.sku === sku || p.variants.some((v) => v.sku === sku)) ??
        null
      );
    },
    async create(input) {
      const prod: ProductEntity = { id: crypto.randomUUID(), ...input };
      products.set(prod.id, prod);
      return prod;
    },
    async update(id, patch) {
      const cur = products.get(id);
      if (!cur) return null;
      const next = { ...cur, ...patch };
      products.set(id, next);
      return next;
    },
    async deleteById(id) {
      return products.delete(id);
    },
  };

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
      const next = {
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
      const next = { ...cur, reserved: cur.reserved + quantity, updatedAt: new Date().toISOString() };
      inventories.set(sku, next);
      return next;
    },
    async releaseReservedAtomic(sku, quantity) {
      const cur = inventories.get(sku);
      if (!cur || cur.reserved < quantity) return null;
      const next = { ...cur, reserved: cur.reserved - quantity, updatedAt: new Date().toISOString() };
      inventories.set(sku, next);
      return next;
    },
    async commitReservedAtomic(sku, quantity) {
      const cur = inventories.get(sku);
      if (!cur || cur.onHand < quantity || cur.reserved < quantity) return null;
      const next = {
        ...cur,
        onHand: cur.onHand - quantity,
        reserved: cur.reserved - quantity,
        updatedAt: new Date().toISOString(),
      };
      inventories.set(sku, next);
      return next;
    },
    async recordMovement(input) {
      const m: InventoryMovementRecord = { id: crypto.randomUUID(), ...input, createdAt: new Date().toISOString() };
      movements.push(m);
      return m;
    },
    async listMovementsBySku(sku) {
      return movements.filter((m) => m.sku === sku);
    },
    async createReservation(input) {
      const r: InventoryReservation = { id: crypto.randomUUID(), ...input };
      reservations.set(r.id, r);
      return r;
    },
    async findReservationById(id) {
      return reservations.get(id) ?? null;
    },
    async transitionReservationStatus(id, from, to, timestampIso) {
      const cur = reservations.get(id);
      if (!cur || cur.status !== from) return null;
      const next: InventoryReservation = {
        ...cur,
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

  const couponsRepo: CouponRepository = {
    async findAll() {
      return [...coupons.values()];
    },
    async findByCode(code) {
      return coupons.get(code.toUpperCase()) ?? null;
    },
    async create(input) {
      const c: StoredCoupon = { id: crypto.randomUUID(), ...input, code: input.code.toUpperCase(), usedCount: 0 };
      coupons.set(c.code, c);
      return c;
    },
    async updateByCode(code, patch) {
      const cur = coupons.get(code.toUpperCase());
      if (!cur) return null;
      const next = { ...cur, ...patch };
      coupons.set(cur.code, next);
      return next;
    },
    async incrementUsage(code) {
      const cur = coupons.get(code.toUpperCase());
      if (!cur) return null;
      if (cur.usageLimit !== undefined && cur.usedCount >= cur.usageLimit) return null;
      const next = { ...cur, usedCount: cur.usedCount + 1 };
      coupons.set(cur.code, next);
      return next;
    },
  };

  const cartRepo: CartRepository = {
    async findByUserId(userId) {
      return carts.get(userId) ?? null;
    },
    async save(cart) {
      const saved: StoredCart = {
        id: carts.get(cart.userId)?.id ?? crypto.randomUUID(),
        ...cart,
        updatedAt: new Date().toISOString(),
      };
      carts.set(cart.userId, saved);
      return saved;
    },
    async clear(userId) {
      const cur = carts.get(userId);
      if (cur) carts.set(userId, { ...cur, items: [], appliedCouponCode: undefined });
    },
  };

  const wishlistRepo: WishlistRepository = {
    async findByUserId(userId) {
      return wishlists.get(userId) ?? null;
    },
    async save(userId, items) {
      const w: Wishlist = { id: wishlists.get(userId)?.id ?? crypto.randomUUID(), userId, items, updatedAt: new Date().toISOString() };
      wishlists.set(userId, w);
      return w;
    },
  };

  const ordersRepo: OrderRepository = {
    async findById(id) {
      return orders.get(id) ?? null;
    },
    async findByIdempotencyKey(key) {
      return [...orders.values()].find((o) => o.idempotencyKey === key) ?? null;
    },
    async findByUserId(userId) {
      return [...orders.values()].filter((o) => o.userId === userId);
    },
    async findAll() {
      return [...orders.values()];
    },
    async create(input) {
      const now = new Date().toISOString();
      const o: OrderWithReservations = { id: crypto.randomUUID(), ...input, createdAt: now, updatedAt: now };
      orders.set(o.id, o);
      return o;
    },
    async updateStatus(id, patch) {
      const cur = orders.get(id);
      if (!cur) return null;
      const next = { ...cur, ...patch, updatedAt: new Date().toISOString() };
      orders.set(id, next);
      return next;
    },
  };

  const paymentsRepo: PaymentRepository = {
    async findByOrderId(orderId) {
      return [...payments.values()].find((p) => p.orderId === orderId) ?? null;
    },
    async findByProviderOrderId(provider, providerOrderId) {
      return (
        [...payments.values()].find(
          (p) => p.provider === provider && p.providerOrderId === providerOrderId,
        ) ?? null
      );
    },
    async create(input) {
      const now = new Date().toISOString();
      const p: PaymentRecord = { id: crypto.randomUUID(), ...input, createdAt: now, updatedAt: now };
      payments.set(p.id, p);
      return p;
    },
    async recordWebhookOutcome({ paymentId, eventId, status, providerPaymentId, failureReason }) {
      const cur = payments.get(paymentId);
      if (!cur || cur.processedEventIds.includes(eventId)) {
        return { applied: false, payment: cur ?? null };
      }
      const next: PaymentRecord = {
        ...cur,
        status,
        ...(providerPaymentId ? { providerPaymentId } : {}),
        ...(failureReason ? { failureReason } : {}),
        processedEventIds: [...cur.processedEventIds, eventId],
        updatedAt: new Date().toISOString(),
      };
      payments.set(paymentId, next);
      return { applied: true, payment: next };
    },
  };

  const shipmentsRepo: ShipmentRepository = {
    async findByOrderId(orderId) {
      return [...shipments.values()].find((s) => s.orderId === orderId) ?? null;
    },
    async create(input) {
      const now = new Date().toISOString();
      const s: ShipmentRecord = { id: crypto.randomUUID(), ...input, createdAt: now, updatedAt: now };
      shipments.set(s.id, s);
      return s;
    },
  };

  return {
    usersRepo,
    sessionsRepo,
    usersByEmail,
    categoriesRepo,
    productsRepo,
    products,
    inventoryRepo,
    inventories,
    couponsRepo,
    cartRepo,
    wishlistRepo,
    ordersRepo,
    paymentsRepo,
    shipmentsRepo,
  };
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

describe('Automatic zero-stock inventory initialization on product create/update', () => {
  it('creates zero-stock records for base & variant SKUs, preserves stock on update, and rolls back on partial failure', async () => {
    const repos = createPhase5Repos();
    const cat = await repos.categoriesRepo.create({
      slug: 'skin-care',
      name: 'Skin Care',
      attributeKeys: ['volume'],
      order: 0,
      active: true,
    });

    const svc = createProductService({
      productsRepo: repos.productsRepo,
      categoriesRepo: repos.categoriesRepo,
      storeConfig: cosmeticsStoreConfig,
      inventoryRepo: repos.inventoryRepo,
    });

    const prod = await svc.createProduct({
      name: 'Hydra Mist',
      slug: 'hydra-mist',
      description: 'Refreshing mist.',
      brandId: 'b1',
      categoryId: cat.id,
      categorySlug: 'skin-care',
      sku: 'HM-BASE',
      basePrice: { amountMinor: 120000, currency: 'INR' },
      images: [],
      variants: [
        {
          id: 'v-30',
          sku: 'HM-30ML',
          name: '30ml',
          optionValues: { volume: '30ml' },
          price: { amountMinor: 120000, currency: 'INR' },
          stock: 0,
          images: [],
          active: true,
        },
      ],
      stock: 0,
      attributes: { volume: '30ml' },
      tags: [],
      status: 'active',
      publicationStatus: 'published',
    });

    expect(repos.inventories.get('HM-BASE')?.onHand).toBe(0);
    expect(repos.inventories.get('HM-30ML')?.onHand).toBe(0);

    // Raise stock on HM-30ML, then update product adding HM-50ML -> HM-30ML must NOT reset!
    await repos.inventoryRepo.adjustOnHandAtomic({ sku: 'HM-30ML', deltaOnHand: 25 });
    await svc.updateProduct(prod.id, {
      variants: [
        ...prod.variants,
        {
          id: 'v-50',
          sku: 'HM-50ML',
          name: '50ml',
          optionValues: { volume: '50ml' },
          price: { amountMinor: 180000, currency: 'INR' },
          stock: 0,
          images: [],
          active: true,
        },
      ],
    });
    expect(repos.inventories.get('HM-30ML')?.onHand).toBe(25);
    expect(repos.inventories.get('HM-50ML')?.onHand).toBe(0);

    // Partial failure rolls back created product
    let callCount = 0;
    const failingInvRepo = {
      findBySku: async () => null,
      ensureSku: async () => {
        callCount += 1;
        if (callCount === 2) throw new Error('Simulated inventory write failure');
        return {
          sku: 'FAIL-BASE',
          productId: 'tmp',
          onHand: 0,
          reserved: 0,
          lowStockThreshold: 5,
          updatedAt: new Date().toISOString(),
        };
      },
    };
    const failingSvc = createProductService({
      productsRepo: repos.productsRepo,
      categoriesRepo: repos.categoriesRepo,
      storeConfig: cosmeticsStoreConfig,
      inventoryRepo: failingInvRepo,
    });
    const beforeCount = repos.products.size;
    await expect(
      failingSvc.createProduct({
        name: 'Rollback Product',
        slug: 'rollback-product',
        description: 'Should roll back.',
        brandId: 'b1',
        categoryId: cat.id,
        categorySlug: 'skin-care',
        sku: 'FAIL-BASE',
        basePrice: { amountMinor: 50000, currency: 'INR' },
        images: [],
        variants: [
          {
            id: 'vf-1',
            sku: 'FAIL-V1',
            name: 'V1',
            optionValues: { volume: '10ml' },
            price: { amountMinor: 50000, currency: 'INR' },
            stock: 0,
            images: [],
            active: true,
          },
        ],
        stock: 0,
        attributes: {},
        tags: [],
        status: 'draft',
        publicationStatus: 'draft',
      }),
    ).rejects.toThrow('Simulated inventory write failure');
    expect(repos.products.size).toBe(beforeCount);
  });
});

describe('Phase 5 Mongoose schemas & Razorpay HMAC adapter', () => {
  it('defines unique indexes on Cart, Wishlist, Coupon, Order, Payment, and Shipment', () => {
    expect((CartModel.schema.path('userId') as unknown as { options?: { unique?: boolean } }).options?.unique).toBe(true);
    expect((WishlistModel.schema.path('userId') as unknown as { options?: { unique?: boolean } }).options?.unique).toBe(true);
    expect((CouponModel.schema.path('code') as unknown as { options?: { unique?: boolean } }).options?.unique).toBe(true);
    expect((OrderModel.schema.path('orderNumber') as unknown as { options?: { unique?: boolean } }).options?.unique).toBe(true);
    expect((OrderModel.schema.path('idempotencyKey') as unknown as { options?: { unique?: boolean } }).options?.unique).toBe(true);
    expect((PaymentModel.schema.path('idempotencyKey') as unknown as { options?: { unique?: boolean } }).options?.unique).toBe(true);
    expect(ShipmentModel.schema.get('strict')).toBe(true);
  });

  it('verifies Razorpay HMAC-SHA256 webhook signatures without installing Razorpay SDK', async () => {
    const adapter = createRazorpayAdapter({ webhookSecret: RAZORPAY_WEBHOOK_SECRET });
    await expect(
      adapter.initiatePayment({
        orderId: 'o1',
        orderNumber: 'ORD-1',
        amount: { amountMinor: 10000, currency: 'INR' },
        idempotencyKey: 'idem-rzp-1',
      }),
    ).rejects.toThrow(/not installed/);

    const payload = JSON.stringify({
      event: 'payment.captured',
      event_id: 'evt_rzp_1',
      payload: { payment: { entity: { id: 'pay_1', order_id: 'order_1' } } },
    });
    const rawBody = Buffer.from(payload, 'utf8');
    const validSig = crypto
      .createHmac('sha256', RAZORPAY_WEBHOOK_SECRET)
      .update(rawBody)
      .digest('hex');

    expect(adapter.verifyWebhookSignature(rawBody, validSig)).toBe(true);
    expect(adapter.verifyWebhookSignature(rawBody, '0000deadbeef')).toBe(false);
    expect(adapter.verifyWebhookSignature(rawBody, undefined)).toBe(false);
  });
});

describe('Phase 5 Cart, Wishlist, Coupons, Checkout, Payments, Webhooks & Orders API', () => {
  it('runs complete commerce flow: cart -> coupon -> wishlist -> idempotent COD/Mock checkout -> webhook idempotency -> shipping', async () => {
    const repos = createPhase5Repos();
    const app = createApp({
      env: testEnv,
      storeConfig: cosmeticsStoreConfig,
      logger: silentLogger,
      db: { isReady: () => true, getStatus: () => 'connected' },
      ...repos,
    });

    const admin = await loginAs(app, repos.usersByEmail, 'admin@example.com', 'admin');
    const buyer = await loginAs(app, repos.usersByEmail, 'buyer@example.com', 'customer');
    const other = await loginAs(app, repos.usersByEmail, 'other@example.com', 'customer');

    // Setup category + published product (auto-initializes 0-stock SKU) + stock 10 + coupon
    const catRes = await admin.agent
      .post('/api/v1/categories')
      .set('X-CSRF-Token', admin.csrf)
      .send({ slug: 'skin-care', name: 'Skin Care', attributeKeys: ['volume'] });
    const prodRes = await admin.agent
      .post('/api/v1/products')
      .set('X-CSRF-Token', admin.csrf)
      .send({
        name: 'Luxury Night Serum',
        slug: 'luxury-night-serum',
        description: 'Restorative night serum.',
        brandId: 'b1',
        categoryId: catRes.body.data.id,
        categorySlug: 'skin-care',
        sku: 'LNS-30',
        basePrice: { amountMinor: 100000, currency: 'INR' },
        status: 'active',
        publicationStatus: 'published',
        attributes: { volume: '30ml' },
      });
    const productId = prodRes.body.data.id as string;
    expect(repos.inventories.get('LNS-30')?.onHand).toBe(0);

    await admin.agent
      .post('/api/v1/inventory/adjust')
      .set('X-CSRF-Token', admin.csrf)
      .send({ sku: 'LNS-30', deltaOnHand: 10, type: 'restock', reason: 'Stock receipt' });

    await admin.agent
      .post('/api/v1/coupons')
      .set('X-CSRF-Token', admin.csrf)
      .send({ code: 'GLOW10', type: 'percentage', value: 10, minOrderMinor: 50000 });

    // Wishlist add & list
    const wlRes = await buyer.agent
      .post('/api/v1/wishlist/items')
      .set('X-CSRF-Token', buyer.csrf)
      .send({ productId });
    expect(wlRes.status).toBe(200);
    expect(wlRes.body.data.items).toHaveLength(1);

    // Shipping quote (mock)
    const shipQuote = await request(app).get('/api/v1/shipping/quote?postalCode=400001&subtotalMinor=100000');
    expect(shipQuote.status).toBe(200);
    expect(shipQuote.body.data.isMock).toBe(true);
    expect(shipQuote.body.data.fee.amountMinor).toBe(0);

    // Cart add 2 units + coupon -> subtotal 200000 - 10% (20000) = 180000
    await buyer.agent
      .post('/api/v1/cart/items')
      .set('X-CSRF-Token', buyer.csrf)
      .send({ productId, quantity: 2 });
    const couponRes = await buyer.agent
      .post('/api/v1/cart/coupon')
      .set('X-CSRF-Token', buyer.csrf)
      .send({ code: 'GLOW10' });
    expect(couponRes.status).toBe(200);
    expect(couponRes.body.data.pricing.discount.amountMinor).toBe(20000);
    expect(couponRes.body.data.pricing.total.amountMinor).toBe(180000);

    // Checkout requires Idempotency-Key
    const noKey = await buyer.agent
      .post('/api/v1/checkout/orders')
      .set('X-CSRF-Token', buyer.csrf)
      .send({ shippingAddress: sampleAddress, paymentProvider: 'mock' });
    expect(noKey.status).toBe(400);

    // Place mock payment order (clearly labeled isMock: true)
    const checkoutRes = await buyer.agent
      .post('/api/v1/checkout/orders')
      .set('X-CSRF-Token', buyer.csrf)
      .set('Idempotency-Key', 'idem-order-mock-001')
      .send({ shippingAddress: sampleAddress, paymentProvider: 'mock' });
    expect(checkoutRes.status).toBe(201);
    expect(checkoutRes.body.data.payment.isMock).toBe(true);
    expect(checkoutRes.body.data.order.status).toBe('pending');
    expect(repos.inventories.get('LNS-30')).toMatchObject({ onHand: 10, reserved: 2 });

    // Idempotent replay returns 200 without duplicating order or reservation
    const replay = await buyer.agent
      .post('/api/v1/checkout/orders')
      .set('X-CSRF-Token', buyer.csrf)
      .set('Idempotency-Key', 'idem-order-mock-001')
      .send({ shippingAddress: sampleAddress, paymentProvider: 'mock' });
    expect(replay.status).toBe(200);
    expect(replay.body.data.idempotentReplay).toBe(true);
    expect(repos.inventories.get('LNS-30')).toMatchObject({ onHand: 10, reserved: 2 });

    const orderId = checkoutRes.body.data.order.id as string;
    const providerOrderId = checkoutRes.body.data.payment.providerOrderId as string;

    // Other customer cannot read this order
    expect((await other.agent.get(`/api/v1/orders/${orderId}`)).status).toBe(403);

    // Webhook with invalid signature rejected
    const whBody = JSON.stringify({
      event: 'payment.captured',
      eventId: 'evt-mock-1',
      providerOrderId,
      providerPaymentId: 'mock_pay_99',
    });
    const badSig = await request(app)
      .post('/api/v1/webhooks/mock')
      .set('Content-Type', 'application/json')
      .set('x-webhook-signature', 'bad-signature')
      .send(whBody);
    expect(badSig.status).toBe(403);

    // Valid HMAC webhook captures payment & deducts stock once
    const goodSig = crypto.createHmac('sha256', MOCK_WEBHOOK_SECRET).update(whBody).digest('hex');
    const whOk = await request(app)
      .post('/api/v1/webhooks/mock')
      .set('Content-Type', 'application/json')
      .set('x-webhook-signature', goodSig)
      .send(whBody);
    expect(whOk.status).toBe(200);
    expect(whOk.body.data.applied).toBe(true);
    expect(whOk.body.data.orderStatus).toBe('confirmed');
    expect(repos.inventories.get('LNS-30')).toMatchObject({ onHand: 8, reserved: 0 });

    // Replaying identical webhook eventId is idempotent (no double deduction!)
    const whDup = await request(app)
      .post('/api/v1/webhooks/mock')
      .set('Content-Type', 'application/json')
      .set('x-webhook-signature', goodSig)
      .send(whBody);
    expect(whDup.status).toBe(200);
    expect(whDup.body.data.applied).toBe(false);
    expect(repos.inventories.get('LNS-30')).toMatchObject({ onHand: 8, reserved: 0 });

    // Admin transitions confirmed -> processing -> packed -> shipped (creates MOCK shipment)
    await admin.agent
      .patch(`/api/v1/orders/${orderId}/status`)
      .set('X-CSRF-Token', admin.csrf)
      .send({ status: 'processing' });
    await admin.agent
      .patch(`/api/v1/orders/${orderId}/status`)
      .set('X-CSRF-Token', admin.csrf)
      .send({ status: 'packed' });
    const shipRes = await admin.agent
      .patch(`/api/v1/orders/${orderId}/status`)
      .set('X-CSRF-Token', admin.csrf)
      .send({ status: 'shipped' });
    expect(shipRes.status).toBe(200);
    expect(shipRes.body.data.shipment.isMock).toBe(true);
    expect(shipRes.body.data.shipment.trackingNumber).toMatch(/^MOCK-/);

    // Invalid jump shipped -> pending rejected
    const badJump = await admin.agent
      .patch(`/api/v1/orders/${orderId}/status`)
      .set('X-CSRF-Token', admin.csrf)
      .send({ status: 'pending' });
    expect(badJump.status).toBe(400);

    // COD order flow commits stock immediately & blocks mock when disabled
    await buyer.agent
      .post('/api/v1/cart/items')
      .set('X-CSRF-Token', buyer.csrf)
      .send({ productId, quantity: 1 });
    const codRes = await buyer.agent
      .post('/api/v1/checkout/orders')
      .set('X-CSRF-Token', buyer.csrf)
      .set('Idempotency-Key', 'idem-order-cod-001')
      .send({ shippingAddress: sampleAddress, paymentProvider: 'cod' });
    expect(codRes.status).toBe(201);
    expect(codRes.body.data.order.status).toBe('confirmed');
    expect(codRes.body.data.order.paymentStatus).toBe('pending');
    expect(repos.inventories.get('LNS-30')).toMatchObject({ onHand: 7, reserved: 0 });
  });

  it('blocks mock payment checkout when ALLOW_MOCK_PAYMENTS=false', async () => {
    const repos = createPhase5Repos();
    const app = createApp({
      env: { ...testEnv, ALLOW_MOCK_PAYMENTS: false },
      storeConfig: cosmeticsStoreConfig,
      logger: silentLogger,
      db: { isReady: () => true, getStatus: () => 'connected' },
      ...repos,
    });
    const buyer = await loginAs(app, repos.usersByEmail, 'buyer2@example.com', 'customer');
    const res = await buyer.agent
      .post('/api/v1/checkout/orders')
      .set('X-CSRF-Token', buyer.csrf)
      .set('Idempotency-Key', 'idem-blocked-mock')
      .send({ shippingAddress: sampleAddress, paymentProvider: 'mock' });
    expect(res.status).toBe(403);
  });
});
