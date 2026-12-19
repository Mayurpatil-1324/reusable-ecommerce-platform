import type { InventoryRecord, InventoryReservation } from '@platform/shared-types';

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

export function isReservationExpired(
  reservation: Pick<InventoryReservation, 'status' | 'expiresAt'>,
  nowIso: string = new Date().toISOString(),
): boolean {
  return reservation.status === 'active' && reservation.expiresAt <= nowIso;
}

/**
 * Computes next inventory balance while strictly preventing negative onHand,
 * negative reserved, or negative available stock (overselling).
 */
export function computeNextInventoryBalance(
  current: Pick<InventoryRecord, 'onHand' | 'reserved'>,
  deltaOnHand: number,
  deltaReserved: number,
): { onHand: number; reserved: number; available: number } {
  const nextOnHand = current.onHand + deltaOnHand;
  const nextReserved = current.reserved + deltaReserved;

  if (!Number.isInteger(nextOnHand) || !Number.isInteger(nextReserved)) {
    throw new RangeError('Inventory quantities must be integers');
  }
  if (nextOnHand < 0) {
    throw new RangeError(`Insufficient stock on hand (would become ${nextOnHand})`);
  }
  if (nextReserved < 0) {
    throw new RangeError(`Reserved stock cannot become negative (would become ${nextReserved})`);
  }
  const available = nextOnHand - nextReserved;
  if (available < 0) {
    throw new RangeError(
      `Available stock cannot become negative (onHand=${nextOnHand}, reserved=${nextReserved})`,
    );
  }

  return { onHand: nextOnHand, reserved: nextReserved, available };
}
