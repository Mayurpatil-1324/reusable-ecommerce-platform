import { getSellableQuantity, isLowStock } from '@platform/ecommerce-core';
import type {
  InventoryMovementRecord,
  InventoryMovementType,
  InventoryRecord,
  InventoryReservation,
  InventorySummary,
} from '@platform/shared-types';
import { AppError } from '../../errors/app-error.js';
import type { InventoryRepository } from './inventory.repository.js';

export function toInventorySummary(record: InventoryRecord): InventorySummary {
  return {
    sku: record.sku,
    productId: record.productId,
    ...(record.variantId ? { variantId: record.variantId } : {}),
    onHand: record.onHand,
    reserved: record.reserved,
    available: getSellableQuantity(record),
    lowStockThreshold: record.lowStockThreshold,
    isLowStock: isLowStock(record),
    updatedAt: record.updatedAt,
  };
}

export interface InventoryServiceDeps {
  inventoryRepo: InventoryRepository;
  now?: () => Date;
}

export function createInventoryService(deps: InventoryServiceDeps) {
  const now = deps.now ?? (() => new Date());

  return {
    async expireStaleReservations(sku?: string): Promise<number> {
      const nowIso = now().toISOString();
      const stale = await deps.inventoryRepo.findExpiredActiveReservations(nowIso, sku);
      let expiredCount = 0;

      for (const resv of stale) {
        const transitioned = await deps.inventoryRepo.transitionReservationStatus(
          resv.id,
          'active',
          'expired',
          nowIso,
        );
        if (!transitioned) continue;

        const updated = await deps.inventoryRepo.releaseReservedAtomic(resv.sku, resv.quantity);
        if (updated) {
          await deps.inventoryRepo.recordMovement({
            sku: resv.sku,
            productId: updated.productId,
            variantId: updated.variantId,
            type: 'reservation_release',
            deltaOnHand: 0,
            deltaReserved: -resv.quantity,
            balanceOnHand: updated.onHand,
            balanceReserved: updated.reserved,
            reason: 'Reservation expired automatically',
            referenceId: resv.orderId,
          });
        }
        expiredCount += 1;
      }

      return expiredCount;
    },

    async getInventoryBySku(sku: string): Promise<{
      inventory: InventorySummary;
      movements: InventoryMovementRecord[];
    }> {
      await this.expireStaleReservations(sku);
      const record = await deps.inventoryRepo.findBySku(sku);
      if (!record) {
        throw AppError.notFound(`Inventory record for SKU "${sku}" not found`);
      }
      const movements = await deps.inventoryRepo.listMovementsBySku(sku, 50);
      return { inventory: toInventorySummary(record), movements };
    },

    async adjustInventory(input: {
      sku: string;
      productId?: string;
      variantId?: string;
      deltaOnHand: number;
      type: Extract<
        InventoryMovementType,
        'initial_stock' | 'restock' | 'manual_adjustment' | 'return_restock' | 'damage_writeoff'
      >;
      reason: string;
      referenceId?: string;
      lowStockThreshold?: number;
      actorUserId?: string;
    }): Promise<{ inventory: InventorySummary; movement: InventoryMovementRecord }> {
      if (input.type === 'damage_writeoff' && input.deltaOnHand > 0) {
        throw AppError.badRequest('damage_writeoff adjustment must use a negative deltaOnHand');
      }
      if ((input.type === 'restock' || input.type === 'initial_stock' || input.type === 'return_restock') && input.deltaOnHand < 0) {
        throw AppError.badRequest(`${input.type} adjustment must use a positive deltaOnHand`);
      }

      let record = await deps.inventoryRepo.findBySku(input.sku);
      if (!record) {
        if (!input.productId) {
          throw AppError.badRequest(
            `SKU "${input.sku}" does not exist yet; provide productId to initialize inventory`,
          );
        }
        record = await deps.inventoryRepo.ensureSku({
          sku: input.sku,
          productId: input.productId,
          variantId: input.variantId,
          lowStockThreshold: input.lowStockThreshold,
        });
      }

      const updated = await deps.inventoryRepo.adjustOnHandAtomic({
        sku: input.sku,
        deltaOnHand: input.deltaOnHand,
        lowStockThreshold: input.lowStockThreshold,
      });

      if (!updated) {
        throw AppError.conflict(
          `Adjustment would make available stock negative for SKU "${input.sku}" (onHand=${record.onHand}, reserved=${record.reserved}, delta=${input.deltaOnHand})`,
        );
      }

      const movement = await deps.inventoryRepo.recordMovement({
        sku: input.sku,
        productId: updated.productId,
        variantId: updated.variantId,
        type: input.type,
        deltaOnHand: input.deltaOnHand,
        deltaReserved: 0,
        balanceOnHand: updated.onHand,
        balanceReserved: updated.reserved,
        reason: input.reason,
        referenceId: input.referenceId,
        actorUserId: input.actorUserId,
      });

      return { inventory: toInventorySummary(updated), movement };
    },

    async reserveStock(input: {
      sku: string;
      quantity: number;
      orderId: string;
      ttlMinutes: number;
      reason?: string;
      actorUserId?: string;
    }): Promise<{ inventory: InventorySummary; reservation: InventoryReservation }> {
      await this.expireStaleReservations(input.sku);

      const existing = await deps.inventoryRepo.findBySku(input.sku);
      if (!existing) {
        throw AppError.notFound(`Inventory record for SKU "${input.sku}" not found`);
      }

      const updated = await deps.inventoryRepo.reserveStockAtomic(input.sku, input.quantity);
      if (!updated) {
        throw AppError.conflict(
          `Insufficient available stock for SKU "${input.sku}" (requested ${input.quantity})`,
        );
      }

      const expiresAt = new Date(now().getTime() + input.ttlMinutes * 60 * 1000).toISOString();
      const reservation = await deps.inventoryRepo.createReservation({
        sku: input.sku,
        orderId: input.orderId,
        quantity: input.quantity,
        expiresAt,
        status: 'active',
        reason: input.reason ?? 'Order stock reservation',
        actorUserId: input.actorUserId,
      });

      await deps.inventoryRepo.recordMovement({
        sku: input.sku,
        productId: updated.productId,
        variantId: updated.variantId,
        type: 'order_reservation',
        deltaOnHand: 0,
        deltaReserved: input.quantity,
        balanceOnHand: updated.onHand,
        balanceReserved: updated.reserved,
        reason: input.reason ?? 'Order stock reservation',
        referenceId: input.orderId,
        actorUserId: input.actorUserId,
      });

      return { inventory: toInventorySummary(updated), reservation };
    },

    async releaseReservation(input: {
      reservationId: string;
      reason: string;
      actorUserId?: string;
    }): Promise<{ inventory: InventorySummary; reservation: InventoryReservation }> {
      const existing = await deps.inventoryRepo.findReservationById(input.reservationId);
      if (!existing) {
        throw AppError.notFound(`Reservation "${input.reservationId}" not found`);
      }

      const transitioned = await deps.inventoryRepo.transitionReservationStatus(
        input.reservationId,
        'active',
        'released',
        now().toISOString(),
      );
      if (!transitioned) {
        throw AppError.conflict(
          `Reservation "${input.reservationId}" is already ${existing.status}`,
        );
      }

      const updated = await deps.inventoryRepo.releaseReservedAtomic(
        transitioned.sku,
        transitioned.quantity,
      );
      if (!updated) {
        throw AppError.conflict(
          `Failed to release reserved quantity for SKU "${transitioned.sku}"`,
        );
      }

      await deps.inventoryRepo.recordMovement({
        sku: transitioned.sku,
        productId: updated.productId,
        variantId: updated.variantId,
        type: 'reservation_release',
        deltaOnHand: 0,
        deltaReserved: -transitioned.quantity,
        balanceOnHand: updated.onHand,
        balanceReserved: updated.reserved,
        reason: input.reason,
        referenceId: transitioned.orderId,
        actorUserId: input.actorUserId,
      });

      return { inventory: toInventorySummary(updated), reservation: transitioned };
    },

    /**
     * Deducts stock ONLY after confirmed payment (never on checkout page visit or frontend redirect).
     */
    async commitReservation(input: {
      reservationId: string;
      reason: string;
      actorUserId?: string;
    }): Promise<{ inventory: InventorySummary; reservation: InventoryReservation }> {
      const existing = await deps.inventoryRepo.findReservationById(input.reservationId);
      if (!existing) {
        throw AppError.notFound(`Reservation "${input.reservationId}" not found`);
      }

      const transitioned = await deps.inventoryRepo.transitionReservationStatus(
        input.reservationId,
        'active',
        'committed',
        now().toISOString(),
      );
      if (!transitioned) {
        throw AppError.conflict(
          `Reservation "${input.reservationId}" cannot be committed (status: ${existing.status})`,
        );
      }

      const updated = await deps.inventoryRepo.commitReservedAtomic(
        transitioned.sku,
        transitioned.quantity,
      );
      if (!updated) {
        throw AppError.conflict(
          `Failed to deduct committed stock for SKU "${transitioned.sku}"`,
        );
      }

      await deps.inventoryRepo.recordMovement({
        sku: transitioned.sku,
        productId: updated.productId,
        variantId: updated.variantId,
        type: 'order_deduction',
        deltaOnHand: -transitioned.quantity,
        deltaReserved: -transitioned.quantity,
        balanceOnHand: updated.onHand,
        balanceReserved: updated.reserved,
        reason: input.reason,
        referenceId: transitioned.orderId,
        actorUserId: input.actorUserId,
      });

      return { inventory: toInventorySummary(updated), reservation: transitioned };
    },
  };
}

export type InventoryService = ReturnType<typeof createInventoryService>;
