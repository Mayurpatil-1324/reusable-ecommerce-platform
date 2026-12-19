import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { CurrencyCode, PaymentProviderKey } from '@platform/shared-types';
import {
  checkoutPlaceOrderSchema,
  idParamSchema,
  mockPaymentSimulateSchema,
  orderStatusUpdateInputSchema,
  shippingRateQuerySchema,
} from '@platform/validation';
import type { ShippingProviderAdapter } from '../../adapters/shipping/shipping-provider.adapter.js';
import { AppError } from '../../errors/app-error.js';
import { requireAuth, requirePermission } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import type { OrdersService } from './orders.service.js';

export interface OrdersRoutersDeps {
  ordersService: OrdersService;
  shippingAdapter: ShippingProviderAdapter;
  currency: CurrencyCode;
  allowMockPayments: boolean;
  csrfMiddleware: RequestHandler;
}

export function createCheckoutRouter(deps: OrdersRoutersDeps): Router {
  const router = Router();
  router.use(requireAuth);

  router.post(
    '/orders',
    deps.csrfMiddleware,
    validateRequest({ body: checkoutPlaceOrderSchema }),
    async (req, res, next) => {
      try {
        const idempotencyKey = req.header('idempotency-key')?.trim();
        if (!idempotencyKey || idempotencyKey.length < 8) {
          throw AppError.badRequest('Idempotency-Key header (min 8 chars) is required');
        }

        const result = await deps.ordersService.placeOrder({
          userId: req.auth!.userId,
          shippingAddress: req.body.shippingAddress,
          billingAddress: req.body.billingAddress,
          paymentProvider: req.body.paymentProvider,
          couponCode: req.body.couponCode,
          notes: req.body.notes,
          idempotencyKey,
        });

        res.status(result.idempotentReplay ? 200 : 201).json({
          success: true,
          data: result,
          meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}

export function createOrdersRouter(deps: OrdersRoutersDeps): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (req, res, next) => {
    try {
      const orders = await deps.ordersService.listUserOrders(req.auth!.userId);
      res.status(200).json({
        success: true,
        data: orders,
        meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/admin', requirePermission('orders:read'), async (req, res, next) => {
    try {
      const orders = await deps.ordersService.listAllOrders();
      res.status(200).json({
        success: true,
        data: orders,
        meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', validateRequest({ params: idParamSchema }), async (req, res, next) => {
    try {
      const { id } = req.validated!.params as { id: string };
      const isAdmin = req.auth!.permissions.includes('orders:read');
      const data = await deps.ordersService.getOrderDetail(id, {
        userId: req.auth!.userId,
        isAdmin,
      });
      res.status(200).json({
        success: true,
        data,
        meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/:id/status',
    requirePermission('orders:write'),
    deps.csrfMiddleware,
    validateRequest({ params: idParamSchema, body: orderStatusUpdateInputSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.validated!.params as { id: string };
        const data = await deps.ordersService.updateOrderStatus(id, req.body.status);
        res.status(200).json({
          success: true,
          data,
          meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}

export function createPaymentsRouter(deps: OrdersRoutersDeps): Router {
  const router = Router();
  router.use(requireAuth);

  /**
   * Explicitly labeled MOCK payment completion endpoint (non-production only).
   * Never available when ALLOW_MOCK_PAYMENTS=false.
   */
  router.post(
    '/:orderId/mock-complete',
    deps.csrfMiddleware,
    validateRequest({ body: mockPaymentSimulateSchema }),
    async (req, res, next) => {
      try {
        if (!deps.allowMockPayments) {
          throw AppError.forbidden('Mock payment simulation is disabled');
        }
        const orderId = String(req.params.orderId ?? '');
        const detail = await deps.ordersService.getOrderDetail(orderId, {
          userId: req.auth!.userId,
          isAdmin: req.auth!.permissions.includes('orders:write'),
        });
        if (!detail.payment || detail.payment.provider !== 'mock' || !detail.payment.isMock) {
          throw AppError.badRequest('Mock completion is allowed ONLY for mock payment records');
        }
        if (!detail.payment.providerOrderId) {
          throw AppError.badRequest('Missing providerOrderId on mock payment record');
        }

        const result = await deps.ordersService.processVerifiedPaymentOutcome({
          provider: 'mock',
          providerOrderId: detail.payment.providerOrderId,
          eventId: `mock_evt_${detail.payment.id}_${req.body.outcome}`,
          outcome: req.body.outcome === 'success' ? 'captured' : 'failed',
          providerPaymentId: `mock_pay_${detail.payment.id}`,
          failureReason: req.body.failureReason,
        });

        res.status(200).json({
          success: true,
          data: {
            isMock: true,
            warning: 'SIMULATED MOCK PAYMENT — NOT A REAL CHARGE',
            ...result,
          },
          meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}

export function createShippingRouter(deps: OrdersRoutersDeps): Router {
  const router = Router();

  router.get('/quote', validateRequest({ query: shippingRateQuerySchema }), async (req, res, next) => {
    try {
      const { postalCode, subtotalMinor } = req.validated!.query as {
        postalCode: string;
        subtotalMinor: number;
      };
      const quote = await deps.shippingAdapter.quoteShipping({
        postalCode,
        subtotalMinor,
        currency: deps.currency,
      });
      res.status(200).json({
        success: true,
        data: quote,
        meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

export function createWebhooksRouter(ordersService: OrdersService): Router {
  const router = Router();

  router.post('/:provider', async (req, res, next) => {
    try {
      const provider = String(req.params.provider ?? '') as PaymentProviderKey;
      const signatureHeader =
        req.header('x-razorpay-signature') ?? req.header('x-webhook-signature');
      const eventIdHeader = req.header('x-razorpay-event-id') ?? req.header('x-webhook-event-id');
      const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}));

      const result = await ordersService.handleSignedWebhook({
        provider,
        rawBody,
        signatureHeader,
        eventIdHeader,
        payload: (req.body ?? {}) as Record<string, unknown>,
      });

      res.status(200).json({
        success: true,
        data: result,
        meta: { requestId: req.requestId, timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
