import type { InventoryRecord } from '@platform/shared-types';

export function getSellableQuantity(record: Pick<InventoryRecord, 'onHand' | 'reserved'>): number {
  return Math.max(0, record.onHand - record.reserved);
}

export function canFulfillQuantity(
  record: Pick<InventoryRecord, 'onHand' | 'reserved'>,
  quantity: number,
): boolean {
  if (!Number.isInteger(quantity) || quantity <= 0) return false;
  return getSellableQuantity(record) >= quantity;
}

export function isLowStock(
  record: Pick<InventoryRecord, 'onHand' | 'reserved' | 'lowStockThreshold'>,
): boolean {
  return getSellableQuantity(record) <= record.lowStockThreshold;
}
