import { describe, expect, it } from 'vitest';
import { computeNextInventoryBalance, isReservationExpired } from './index.js';

describe('Phase 4 inventory invariants', () => {
  it('computes safe inventory transitions and rejects negative balances', () => {
    expect(computeNextInventoryBalance({ onHand: 10, reserved: 2 }, -3, 0)).toEqual({
      onHand: 7,
      reserved: 2,
      available: 5,
    });
    expect(() => computeNextInventoryBalance({ onHand: 10, reserved: 8 }, -3, 0)).toThrow(
      /Available stock cannot become negative/,
    );
    expect(() => computeNextInventoryBalance({ onHand: 2, reserved: 0 }, -5, 0)).toThrow(
      /Insufficient stock on hand/,
    );
    expect(() => computeNextInventoryBalance({ onHand: 5, reserved: 1 }, 0, -2)).toThrow(
      /Reserved stock cannot become negative/,
    );
  });

  it('identifies expired active reservations accurately', () => {
    expect(
      isReservationExpired(
        { status: 'active', expiresAt: '2026-01-01T00:00:00.000Z' },
        '2026-01-01T00:01:00.000Z',
      ),
    ).toBe(true);
    expect(
      isReservationExpired(
        { status: 'committed', expiresAt: '2026-01-01T00:00:00.000Z' },
        '2026-01-01T00:01:00.000Z',
      ),
    ).toBe(false);
  });
});
