import crypto from 'node:crypto';
import type { Money, PaymentProviderKey, PaymentStatus } from '@platform/shared-types';

export interface InitiatePaymentInput {
  orderId: string;
  orderNumber: string;
  amount: Money;
  idempotencyKey: string;
}

export interface InitiatePaymentResult {
  provider: PaymentProviderKey;
  providerOrderId: string;
  status: PaymentStatus;
  isMock: boolean;
  /** Safe client-facing metadata (zero secrets). */
  clientPayload?: Record<string, unknown>;
}

export interface VerifiedWebhookEvent {
  eventId: string;
  eventType: string;
  providerOrderId?: string;
  providerPaymentId?: string;
  outcome: 'captured' | 'failed' | 'ignored';
  failureReason?: string;
}

export interface PaymentProviderAdapter {
  readonly provider: PaymentProviderKey;
  readonly isMock: boolean;
  initiatePayment(input: InitiatePaymentInput): Promise<InitiatePaymentResult>;
  verifyWebhookSignature(rawBody: Buffer, signatureHeader: string | undefined): boolean;
  parseWebhookEvent(payload: Record<string, unknown>, eventIdHeader?: string): VerifiedWebhookEvent;
}

export function timingSafeHexEquals(expectedHex: string, actualHex: string): boolean {
  const a = Buffer.from(expectedHex, 'utf8');
  const b = Buffer.from(actualHex, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Cash on Delivery adapter (no online charge).
 */
export function createCodPaymentAdapter(): PaymentProviderAdapter {
  return {
    provider: 'cod',
    isMock: false,
    async initiatePayment(input) {
      return {
        provider: 'cod',
        providerOrderId: `cod_${input.orderNumber}`,
        status: 'pending',
        isMock: false,
        clientPayload: {
          mode: 'cash_on_delivery',
          message: 'Pay in cash upon delivery',
        },
      };
    },
    verifyWebhookSignature() {
      return false;
    },
    parseWebhookEvent() {
      return { eventId: 'cod-none', eventType: 'none', outcome: 'ignored' };
    },
  };
}

/**
 * Clearly labeled MOCK payment provider for development and automated testing.
 * NEVER represents a real payment or charges real money.
 */
export function createMockPaymentAdapter(options: { webhookSecret?: string } = {}): PaymentProviderAdapter {
  const webhookSecret = options.webhookSecret;

  return {
    provider: 'mock',
    isMock: true,
    async initiatePayment(input) {
      return {
        provider: 'mock',
        providerOrderId: `mock_ord_${input.idempotencyKey.slice(0, 20)}`,
        status: 'pending',
        isMock: true,
        clientPayload: {
          isMock: true,
          warning: 'MOCK PAYMENT PROVIDER — NOT A REAL PAYMENT',
          providerOrderId: `mock_ord_${input.idempotencyKey.slice(0, 20)}`,
        },
      };
    },
    verifyWebhookSignature(rawBody, signatureHeader) {
      if (!webhookSecret || !signatureHeader) return false;
      const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
      return timingSafeHexEquals(expected, signatureHeader.trim());
    },
    parseWebhookEvent(payload, eventIdHeader) {
      const eventId =
        eventIdHeader ?? (typeof payload.eventId === 'string' ? payload.eventId : crypto.randomUUID());
      const eventType = typeof payload.event === 'string' ? payload.event : 'mock.unknown';
      const providerOrderId =
        typeof payload.providerOrderId === 'string' ? payload.providerOrderId : undefined;
      const providerPaymentId =
        typeof payload.providerPaymentId === 'string' ? payload.providerPaymentId : undefined;

      if (eventType === 'payment.captured') {
        return { eventId, eventType, providerOrderId, providerPaymentId, outcome: 'captured' };
      }
      if (eventType === 'payment.failed') {
        return {
          eventId,
          eventType,
          providerOrderId,
          providerPaymentId,
          outcome: 'failed',
          failureReason: typeof payload.reason === 'string' ? payload.reason : 'Mock payment failed',
        };
      }
      return { eventId, eventType, providerOrderId, providerPaymentId, outcome: 'ignored' };
    },
  };
}

/**
 * Provider-independent Razorpay adapter interface WITH cryptographic HMAC-SHA256
 * webhook verification. Razorpay SDK is intentionally NOT installed yet.
 */
export function createRazorpayAdapter(options: { webhookSecret?: string } = {}): PaymentProviderAdapter {
  return {
    provider: 'razorpay',
    isMock: false,
    async initiatePayment() {
      throw new Error(
        'Razorpay SDK is not installed/configured yet. Use "mock" (non-production) or "cod" until Razorpay credentials are approved.',
      );
    },
    verifyWebhookSignature(rawBody, signatureHeader) {
      if (!options.webhookSecret || !signatureHeader) return false;
      const expected = crypto
        .createHmac('sha256', options.webhookSecret)
        .update(rawBody)
        .digest('hex');
      return timingSafeHexEquals(expected, signatureHeader.trim());
    },
    parseWebhookEvent(payload, eventIdHeader) {
      const eventId =
        eventIdHeader ?? (typeof payload.event_id === 'string' ? payload.event_id : '');
      const eventType = typeof payload.event === 'string' ? payload.event : 'unknown';

      const paymentEntity = (
        payload.payload as { payment?: { entity?: Record<string, unknown> } } | undefined
      )?.payment?.entity;

      const providerOrderId =
        typeof paymentEntity?.order_id === 'string' ? paymentEntity.order_id : undefined;
      const providerPaymentId =
        typeof paymentEntity?.id === 'string' ? paymentEntity.id : undefined;

      if (eventType === 'payment.captured') {
        return {
          eventId: eventId || `rzp_${providerPaymentId ?? 'unknown'}_captured`,
          eventType,
          providerOrderId,
          providerPaymentId,
          outcome: 'captured',
        };
      }
      if (eventType === 'payment.failed') {
        return {
          eventId: eventId || `rzp_${providerPaymentId ?? 'unknown'}_failed`,
          eventType,
          providerOrderId,
          providerPaymentId,
          outcome: 'failed',
          failureReason:
            typeof paymentEntity?.error_description === 'string'
              ? paymentEntity.error_description
              : 'Razorpay payment failed',
        };
      }
      return {
        eventId: eventId || `rzp_${eventType}`,
        eventType,
        providerOrderId,
        providerPaymentId,
        outcome: 'ignored',
      };
    },
  };
}
