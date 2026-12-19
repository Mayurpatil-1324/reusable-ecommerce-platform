import crypto from 'node:crypto';
import { calculateCartPricing, getSellableQuantity } from '@platform/ecommerce-core';
import { getEffectivePrice, getPrimaryImage } from '@platform/product-engine';
import type { CartItem, CurrencyCode, PricingBreakdown } from '@platform/shared-types';
import { AppError } from '../../errors/app-error.js';
import type { CouponRepository } from '../coupons/coupons.repository.js';
import type { InventoryRepository } from '../inventory/inventory.repository.js';
import type { ProductRepository } from '../products/products.repository.js';
import type { CartRepository, StoredCart } from './cart.repository.js';

export interface CartView {
  cart: StoredCart;
  pricing: PricingBreakdown;
}

export interface CartServiceDeps {
  cartRepo: CartRepository;
  productsRepo: ProductRepository;
  inventoryRepo: InventoryRepository;
  couponsRepo: CouponRepository;
  currency: CurrencyCode;
  now?: () => Date;
}

export function createCartService(deps: CartServiceDeps) {
  const now = deps.now ?? (() => new Date());

  async function buildCartView(cart: StoredCart): Promise<CartView> {
    const coupon = cart.appliedCouponCode
      ? await deps.couponsRepo.findByCode(cart.appliedCouponCode)
      : undefined;

    const pricedItems: CartItem[] = cart.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      variantId: item.variantId,
      sku: item.sku,
      name: item.name,
      variantName: item.variantName,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      availableStock: item.quantity,
      ...(item.imageUrl ? { image: { url: item.imageUrl, alt: item.name } } : {}),
    }));

    const pricing = calculateCartPricing({
      items: pricedItems,
      currency: cart.currency,
      coupon: coupon ?? undefined,
      nowIso: now().toISOString(),
    });

    return { cart, pricing };
  }

  async function getOrCreateCart(userId: string): Promise<StoredCart> {
    const existing = await deps.cartRepo.findByUserId(userId);
    if (existing) return existing;
    return deps.cartRepo.save({
      userId,
      currency: deps.currency,
      items: [],
    });
  }

  async function assertStockAvailable(sku: string, quantity: number) {
    const inv = await deps.inventoryRepo.findBySku(sku);
    if (!inv || getSellableQuantity(inv) < quantity) {
      throw AppError.conflict(
        `Insufficient available stock for SKU "${sku}" (requested ${quantity})`,
      );
    }
  }

  return {
    async getCart(userId: string): Promise<CartView> {
      const cart = await getOrCreateCart(userId);
      return buildCartView(cart);
    },

    async addItem(
      userId: string,
      input: { productId: string; variantId?: string; quantity: number },
    ): Promise<CartView> {
      const product = await deps.productsRepo.findById(input.productId);
      if (!product || product.publicationStatus !== 'published' || product.status !== 'active') {
        throw AppError.notFound('Product is not available');
      }

      const variant = input.variantId
        ? product.variants.find((v) => v.id === input.variantId && v.active)
        : undefined;
      if (input.variantId && !variant) {
        throw AppError.notFound('Selected product variant is not available');
      }

      const sku = variant ? variant.sku : product.sku;
      const unitPrice = getEffectivePrice(product, variant);
      const image = getPrimaryImage(product, variant);
      const cart = await getOrCreateCart(userId);

      const items = [...cart.items];
      const existingIdx = items.findIndex(
        (i) => i.productId === product.id && i.variantId === variant?.id,
      );
      const targetQty = (existingIdx >= 0 ? items[existingIdx]!.quantity : 0) + input.quantity;
      await assertStockAvailable(sku, targetQty);

      if (existingIdx >= 0) {
        items[existingIdx] = {
          ...items[existingIdx]!,
          quantity: targetQty,
          unitPrice,
          sku,
          name: product.name,
          variantName: variant?.name,
          imageUrl: image?.url,
        };
      } else {
        items.push({
          id: crypto.randomUUID(),
          productId: product.id,
          ...(variant ? { variantId: variant.id, variantName: variant.name } : {}),
          sku,
          name: product.name,
          quantity: targetQty,
          unitPrice,
          ...(image ? { imageUrl: image.url } : {}),
        });
      }

      const saved = await deps.cartRepo.save({
        userId,
        currency: cart.currency,
        items,
        appliedCouponCode: cart.appliedCouponCode,
      });
      return buildCartView(saved);
    },

    async updateItemQuantity(
      userId: string,
      itemId: string,
      quantity: number,
    ): Promise<CartView> {
      const cart = await getOrCreateCart(userId);
      const idx = cart.items.findIndex((i) => i.id === itemId);
      if (idx < 0) {
        throw AppError.notFound('Cart item not found');
      }
      const target = cart.items[idx]!;
      await assertStockAvailable(target.sku, quantity);

      const items = [...cart.items];
      items[idx] = { ...target, quantity };
      const saved = await deps.cartRepo.save({
        userId,
        currency: cart.currency,
        items,
        appliedCouponCode: cart.appliedCouponCode,
      });
      return buildCartView(saved);
    },

    async removeItem(userId: string, itemId: string): Promise<CartView> {
      const cart = await getOrCreateCart(userId);
      const items = cart.items.filter((i) => i.id !== itemId);
      const saved = await deps.cartRepo.save({
        userId,
        currency: cart.currency,
        items,
        appliedCouponCode: cart.appliedCouponCode,
      });
      return buildCartView(saved);
    },

    async applyCoupon(userId: string, code: string): Promise<CartView> {
      const cart = await getOrCreateCart(userId);
      const coupon = await deps.couponsRepo.findByCode(code);
      if (!coupon) {
        throw AppError.notFound(`Coupon "${code.toUpperCase()}" not found`);
      }

      const view = await buildCartView({ ...cart, appliedCouponCode: coupon.code });
      if (!view.pricing.appliedCouponCode) {
        throw AppError.badRequest(`Coupon "${coupon.code}" is not eligible for this cart`);
      }
      const saved = await deps.cartRepo.save({
        userId,
        currency: cart.currency,
        items: cart.items,
        appliedCouponCode: coupon.code,
      });
      return buildCartView(saved);
    },

    async clearCart(userId: string): Promise<void> {
      await deps.cartRepo.clear(userId);
    },
  };
}

export type CartService = ReturnType<typeof createCartService>;
