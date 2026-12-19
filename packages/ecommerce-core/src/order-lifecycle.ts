import type { OrderStatus } from '@platform/shared-types';

export const ORDER_STATUS_TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  pending: ['confirmed', 'payment_failed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['packed', 'cancelled'],
  packed: ['shipped', 'cancelled'],
  shipped: ['out_for_delivery', 'delivered'],
  out_for_delivery: ['delivered'],
  delivered: ['return_requested'],
  cancelled: ['refund_initiated'],
  payment_failed: ['pending', 'cancelled'],
  return_requested: ['returned', 'delivered'],
  returned: ['refund_initiated'],
  refund_initiated: ['refunded'],
  refunded: [],
};

const TERMINAL_ORDER_STATUSES: ReadonlySet<OrderStatus> = new Set(['refunded']);

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_STATUS_TRANSITIONS[from].includes(to);
}

export function isTerminalOrderStatus(status: OrderStatus): boolean {
  return TERMINAL_ORDER_STATUSES.has(status);
}

export function assertOrderTransition(from: OrderStatus, to: OrderStatus): void {
  if (!canTransitionOrderStatus(from, to)) {
    throw new Error(`Invalid order status transition from "${from}" to "${to}"`);
  }
}
