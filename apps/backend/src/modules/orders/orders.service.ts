import crypto from 'node:crypto';
import { assertOrderTransition, calculateCartPricing } from '@platform/ecommerce-core';
import { getEffectivePrice, getPrimaryImage } from '@platform/product-engine';
import type {
  Address,
  CartItem,
  CurrencyCode,
  OrderItemSnapshot,
  OrderStatus,
  OrderWithReservations,
  PaymentProviderKey,
  PaymentRecord,
  ShipmentRecord,
} from '@platform/shared-types';
import type { PaymentProviderAdapter } from '../../adapters/payments/payment-provider.adapter.js';
import type { ShippingProviderAdapter } from '../../adapters/shipping/shipping-provider.adapter.js';
import { AppError } from '../../errors/app-error.js';
import type { CartRepository } from '../cart/cart.repository.js';
import type { CouponRepository } from '../coupons/coupons.repository.js';
import type { InventoryService } from '../inventory/inventory.service.js';
import type { ProductRepository } from '../products/products.repository.js';
import type {
  OrderRepository,
  PaymentRepository,
  ShipmentRepository,
} from './orders.repository.js';

export interface OrdersServiceDeps {
  ordersRepo: OrderRepository;
  paymentsRepo: PaymentRepository;
  shipmentsRepo: ShipmentRepository;
  cartRepo: CartRepository;
  productsRepo: ProductRepository;
  couponsRepo: CouponRepository;
  inventoryService: InventoryService;
  paymentAdapters: Readonly<Partial<Record<PaymentProviderKey, PaymentProviderAdapter>>>;
  shippingAdapter: ShippingProviderAdapter;
  currency: CurrencyCode;
  allowMockPayments: boolean;
  now?: () => Date;
}

export interface PlaceOrderInput {
  userId: string;
  shippingAddress: Address;
  billingAddress?: Address;
  paymentProvider: PaymentProviderKey;
  couponCode?: string;
  notes?: string;
  idempotencyKey: string;
}

export interface PlaceOrderResult {
  order: OrderWithReservations;
  payment: PaymentRecord;
  paymentClientPayload?: Record<string, unknown>;
  idempotentReplay: boolean;
}

function generateOrderNumber(now: Date): string {
  const datePart = now.toISOString().slice(0, 10).replaceAll('-', '');
  const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ORD-${datePart}-${randPart}`;
}

export function createOrdersService(deps: OrdersServiceDeps) {
  const now = deps.now ?? (() => new Date());

  async function releaseAllReservations(reservationIds: readonly string[], reason: string) {
    for (const reservationId of reservationIds) {
      await deps.inventoryService
        .releaseReservation({ reservationId, reason })
        .catch(() => {});
    }
  }

  async function commitAllReservations(reservationIds: readonly string[], reason: string) {
    for (const reservationId of reservationIds) {
      await deps.inventoryService.commitReservation({ reservationId, reason });
    }
  }

  return {
    async placeOrder(input: PlaceOrderInput): Promise<PlaceOrderResult> {
      // Idempotency replay protection
      const existingOrder = await deps.ordersRepo.findByIdempotencyKey(input.idempotencyKey);
      if (existingOrder) {
        const existingPayment = await deps.paymentsRepo.findByOrderId(existingOrder.id);
        return {
          order: existingOrder,
          payment: existingPayment!,
          idempotentReplay: true,
        };
      }

      if (input.paymentProvider === 'mock' && !deps.allowMockPayments) {
        throw AppError.forbidden('Mock payment provider is disabled in this environment');
      }

      const adapter = deps.paymentAdapters[input.paymentProvider];
      if (!adapter) {
        throw AppError.badRequest(
          `Payment provider "${input.paymentProvider}" is not configured for this store`,
        );
      }

      const cart = await deps.cartRepo.findByUserId(input.userId);
      if (!cart || cart.items.length === 0) {
        throw AppError.badRequest('Cart is empty');
      }

      // Reload authoritative catalog pricing — never trust client-submitted prices or totals
      const snapshots: OrderItemSnapshot[] = [];
      const pricedItems: CartItem[] = [];
      const lineReserveTargets: { sku: string; quantity: number }[] = [];

      for (const item of cart.items) {
        const product = await deps.productsRepo.findById(item.productId);
        if (!product || product.publicationStatus !== 'published' || product.status !== 'active') {
          throw AppError.badRequest(`Product "${item.name}" is no longer available`);
        }
        const variant = item.variantId
          ? product.variants.find((v) => v.id === item.variantId && v.active)
          : undefined;
        if (item.variantId && !variant) {
          throw AppError.badRequest(`Variant for "${item.name}" is no longer available`);
        }

        const sku = variant ? variant.sku : product.sku;
        const unitPrice = getEffectivePrice(product, variant);
        const image = getPrimaryImage(product, variant);

        snapshots.push({
          productId: product.id,
          ...(variant ? { variantId: variant.id, variantName: variant.name, optionValues: variant.optionValues } : {}),
          sku,
          name: product.name,
          quantity: item.quantity,
          unitPrice,
          lineTotal: { amountMinor: unitPrice.amountMinor * item.quantity, currency: unitPrice.currency },
          ...(image ? { imageUrl: image.url } : {}),
        });

        pricedItems.push({
          id: item.id,
          productId: product.id,
          sku,
          name: product.name,
          quantity: item.quantity,
          unitPrice,
          availableStock: item.quantity,
        });

        lineReserveTargets.push({ sku, quantity: item.quantity });
      }

      const rawSubtotal = pricedItems.reduce((acc, i) => acc + i.unitPrice.amountMinor * i.quantity, 0);
      const shippingQuote = await deps.shippingAdapter.quoteShipping({
        postalCode: input.shippingAddress.postalCode,
        subtotalMinor: rawSubtotal,
        currency: deps.currency,
      });

      const couponCode = input.couponCode ?? cart.appliedCouponCode;
      const coupon = couponCode ? await deps.couponsRepo.findByCode(couponCode) : null;

      const pricing = calculateCartPricing({
        items: pricedItems,
        currency: deps.currency,
        coupon: coupon ?? undefined,
        shippingFeeMinor: shippingQuote.fee.amountMinor,
        nowIso: now().toISOString(),
      });

      const orderNumber = generateOrderNumber(now());
      const reservationIds: string[] = [];

      // Atomically reserve inventory for every line item; release prior reservations on failure
      try {
        for (const target of lineReserveTargets) {
          const { reservation } = await deps.inventoryService.reserveStock({
            sku: target.sku,
            quantity: target.quantity,
            orderId: orderNumber,
            ttlMinutes: 15,
            reason: `Checkout reservation for ${orderNumber}`,
            actorUserId: input.userId,
          });
          reservationIds.push(reservation.id);
        }
      } catch (err) {
        await releaseAllReservations(reservationIds, `Rollback failed checkout for ${orderNumber}`);
        throw err;
      }

      const initResult = await adapter
        .initiatePayment({
          orderId: orderNumber,
          orderNumber,
          amount: pricing.total,
          idempotencyKey: input.idempotencyKey,
        })
        .catch(async (err) => {
          await releaseAllReservations(reservationIds, `Payment initiation failed for ${orderNumber}`);
          throw err;
        });

      const isCod = input.paymentProvider === 'cod';
      const orderStatus: OrderStatus = isCod ? 'confirmed' : 'pending';

      const order = await deps.ordersRepo.create({
        orderNumber,
        userId: input.userId,
        status: orderStatus,
        paymentStatus: 'pending',
        paymentProvider: input.paymentProvider,
        items: snapshots,
        shippingAddress: input.shippingAddress,
        ...(input.billingAddress ? { billingAddress: input.billingAddress } : {}),
        pricing,
        ...(input.notes ? { notes: input.notes } : {}),
        reservationIds,
        idempotencyKey: input.idempotencyKey,
        ...(pricing.appliedCouponCode ? { couponCode: pricing.appliedCouponCode } : {}),
      });

      const payment = await deps.paymentsRepo.create({
        orderId: order.id,
        orderNumber: order.orderNumber,
        provider: initResult.provider,
        providerOrderId: initResult.providerOrderId,
        status: initResult.status,
        amount: pricing.total,
        isMock: initResult.isMock,
        idempotencyKey: input.idempotencyKey,
        processedEventIds: [],
      });

      if (pricing.appliedCouponCode) {
        await deps.couponsRepo.incrementUsage(pricing.appliedCouponCode);
      }

      // COD orders commit stock immediately on confirmation so reservation does not expire before delivery
      if (isCod) {
        await commitAllReservations(order.reservationIds, `COD order confirmed: ${order.orderNumber}`);
      }

      await deps.cartRepo.clear(input.userId);

      return {
        order,
        payment,
        paymentClientPayload: initResult.clientPayload,
        idempotentReplay: false,
      };
    },

    async processVerifiedPaymentOutcome(input: {
      provider: PaymentProviderKey;
      providerOrderId: string;
      eventId: string;
      outcome: 'captured' | 'failed';
      providerPaymentId?: string;
      failureReason?: string;
    }): Promise<{ applied: boolean; order: OrderWithReservations | null; payment: PaymentRecord | null }> {
      const payment = await deps.paymentsRepo.findByProviderOrderId(
        input.provider,
        input.providerOrderId,
      );
      if (!payment) {
        throw AppError.notFound(`Payment for providerOrderId "${input.providerOrderId}" not found`);
      }

      const nextPaymentStatus = input.outcome === 'captured' ? 'captured' : 'failed';
      const outcomeResult = await deps.paymentsRepo.recordWebhookOutcome({
        paymentId: payment.id,
        eventId: input.eventId,
        status: nextPaymentStatus,
        providerPaymentId: input.providerPaymentId,
        failureReason: input.failureReason,
      });

      const order = await deps.ordersRepo.findById(payment.orderId);
      if (!outcomeResult.applied || !order) {
        return { applied: false, order, payment: outcomeResult.payment };
      }

      if (input.outcome === 'captured') {
        await commitAllReservations(
          order.reservationIds,
          `Payment verified (${input.provider}): ${order.orderNumber}`,
        );
        const updatedOrder = await deps.ordersRepo.updateStatus(order.id, {
          status: 'confirmed',
          paymentStatus: 'captured',
        });
        return { applied: true, order: updatedOrder, payment: outcomeResult.payment };
      }

      await releaseAllReservations(
        order.reservationIds,
        `Payment failed (${input.provider}): ${order.orderNumber}`,
      );
      const updatedOrder = await deps.ordersRepo.updateStatus(order.id, {
        status: 'payment_failed',
        paymentStatus: 'failed',
      });
      return { applied: true, order: updatedOrder, payment: outcomeResult.payment };
    },

    async handleSignedWebhook(input: {
      provider: PaymentProviderKey;
      rawBody: Buffer;
      signatureHeader: string | undefined;
      eventIdHeader?: string;
      payload: Record<string, unknown>;
    }) {
      const adapter = deps.paymentAdapters[input.provider];
      if (!adapter) {
        throw AppError.notFound(`Unknown payment provider "${input.provider}"`);
      }
      if (!adapter.verifyWebhookSignature(input.rawBody, input.signatureHeader)) {
        throw AppError.forbidden('Invalid webhook signature', 'UNAUTHORIZED');
      }

      const event = adapter.parseWebhookEvent(input.payload, input.eventIdHeader);
      if (event.outcome === 'ignored' || !event.providerOrderId) {
        return { applied: false, eventType: event.eventType, outcome: 'ignored' as const };
      }

      const res = await this.processVerifiedPaymentOutcome({
        provider: input.provider,
        providerOrderId: event.providerOrderId,
        eventId: event.eventId,
        outcome: event.outcome,
        providerPaymentId: event.providerPaymentId,
        failureReason: event.failureReason,
      });

      return {
        applied: res.applied,
        eventType: event.eventType,
        outcome: event.outcome,
        orderStatus: res.order?.status,
        paymentStatus: res.payment?.status,
      };
    },

    async listUserOrders(userId: string): Promise<OrderWithReservations[]> {
      return deps.ordersRepo.findByUserId(userId);
    },

    async listAllOrders(): Promise<OrderWithReservations[]> {
      return deps.ordersRepo.findAll();
    },

    async getOrderDetail(orderId: string, requester: { userId: string; isAdmin: boolean }) {
      const order = await deps.ordersRepo.findById(orderId);
      if (!order) {
        throw AppError.notFound(`Order "${orderId}" not found`);
      }
      if (!requester.isAdmin && order.userId !== requester.userId) {
        throw AppError.forbidden('You cannot access another customer order');
      }
      const [payment, shipment] = await Promise.all([
        deps.paymentsRepo.findByOrderId(order.id),
        deps.shipmentsRepo.findByOrderId(order.id),
      ]);
      return { order, payment, shipment };
    },

    async updateOrderStatus(orderId: string, nextStatus: OrderStatus): Promise<{
      order: OrderWithReservations;
      shipment: ShipmentRecord | null;
    }> {
      const order = await deps.ordersRepo.findById(orderId);
      if (!order) {
        throw AppError.notFound(`Order "${orderId}" not found`);
      }

      try {
        assertOrderTransition(order.status, nextStatus);
      } catch (err) {
        throw AppError.badRequest(err instanceof Error ? err.message : 'Invalid status transition');
      }

      if (nextStatus === 'cancelled' && order.paymentStatus === 'pending' && order.paymentProvider !== 'cod') {
        await releaseAllReservations(order.reservationIds, `Order cancelled: ${order.orderNumber}`);
      }

      const updated = await deps.ordersRepo.updateStatus(order.id, { status: nextStatus });
      if (!updated) {
        throw AppError.notFound(`Order "${orderId}" not found`);
      }

      let shipment = await deps.shipmentsRepo.findByOrderId(order.id);
      if (nextStatus === 'shipped' && !shipment) {
        const createdShipment = await deps.shippingAdapter.createShipment({
          orderId: order.id,
          orderNumber: order.orderNumber,
          postalCode: order.shippingAddress.postalCode,
        });
        shipment = await deps.shipmentsRepo.create({
          orderId: order.id,
          orderNumber: order.orderNumber,
          provider: createdShipment.provider,
          trackingNumber: createdShipment.trackingNumber,
          status: createdShipment.status,
          isMock: createdShipment.isMock,
          estimatedDeliveryAt: createdShipment.estimatedDeliveryAt,
        });
      }

      return { order: updated, shipment };
    },
  };
}

export type OrdersService = ReturnType<typeof createOrdersService>;
