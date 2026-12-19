import type { CurrencyCode, Money } from '@platform/shared-types';

const CURRENCY_DECIMALS: Record<CurrencyCode, number> = {
  INR: 2,
  USD: 2,
  EUR: 2,
  GBP: 2,
  AED: 2,
};

export function createMoney(amountMinor: number, currency: CurrencyCode): Money {
  if (!Number.isInteger(amountMinor) || amountMinor < 0) {
    throw new RangeError('amountMinor must be a non-negative integer');
  }
  return { amountMinor, currency };
}

export function formatMoney(money: Money, locale = 'en-IN'): string {
  const decimals = CURRENCY_DECIMALS[money.currency];
  const major = money.amountMinor / 10 ** decimals;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: money.currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(major);
}

export function addMoney(a: Money, b: Money): Money {
  if (a.currency !== b.currency) {
    throw new Error(`Currency mismatch: ${a.currency} vs ${b.currency}`);
  }
  return { amountMinor: a.amountMinor + b.amountMinor, currency: a.currency };
}

export function subtractMoney(a: Money, b: Money): Money {
  if (a.currency !== b.currency) {
    throw new Error(`Currency mismatch: ${a.currency} vs ${b.currency}`);
  }
  return { amountMinor: Math.max(0, a.amountMinor - b.amountMinor), currency: a.currency };
}
