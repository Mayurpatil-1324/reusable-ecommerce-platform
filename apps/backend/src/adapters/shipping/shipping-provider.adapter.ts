import crypto from 'node:crypto';
import type { CurrencyCode, Money, ShipmentStatus, ShippingProviderKey } from '@platform/shared-types';

export interface ShippingQuoteInput {
  postalCode: string;
  subtotalMinor: number;
  currency: CurrencyCode;
}

export interface ShippingQuoteResult {
  provider: ShippingProviderKey;
  fee: Money;
  estimatedDaysMin: number;
  estimatedDaysMax: number;
  serviceable: boolean;
  isMock: boolean;
}

export interface CreateShipmentInput {
  orderId: string;
  orderNumber: string;
  postalCode: string;
}

export interface CreateShipmentResult {
  provider: ShippingProviderKey;
  trackingNumber: string;
  status: ShipmentStatus;
  estimatedDeliveryAt: string;
  isMock: boolean;
}

export interface ShippingProviderAdapter {
  readonly provider: ShippingProviderKey;
  readonly isMock: boolean;
  quoteShipping(input: ShippingQuoteInput): Promise<ShippingQuoteResult>;
  createShipment(input: CreateShipmentInput): Promise<CreateShipmentResult>;
}

/**
 * Clearly labeled MOCK shipping adapter for development and testing.
 * Free shipping on orders >= 999.00 INR (99900 minor units), flat 79.00 INR below.
 */
export function createMockShippingAdapter(): ShippingProviderAdapter {
  return {
    provider: 'mock',
    isMock: true,
    async quoteShipping(input) {
      const feeMinor = input.subtotalMinor >= 99_900 ? 0 : 7_900;
      return {
        provider: 'mock',
        fee: { amountMinor: feeMinor, currency: input.currency },
        estimatedDaysMin: 3,
        estimatedDaysMax: 6,
        serviceable: input.postalCode.trim().length >= 3,
        isMock: true,
      };
    },
    async createShipment(input) {
      const trackingSuffix = crypto.randomBytes(4).toString('hex').toUpperCase();
      const eta = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString();
      return {
        provider: 'mock',
        trackingNumber: `MOCK-${input.orderNumber}-${trackingSuffix}`,
        status: 'label_created',
        estimatedDeliveryAt: eta,
        isMock: true,
      };
    },
  };
}
