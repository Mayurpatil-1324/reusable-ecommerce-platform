import type { CurrencyCode, EntityId, ImageAsset, IsoDateString, Money } from './common.js';
import type { Address } from './customer.js';
import type { PaymentProviderKey } from './store.js';

export interface CartItem {
  id: EntityId;
  productId: EntityId;
  variantId?: EntityId;
  sku: string;
  name: string;
  variantName?: string;
  quantity: number;
  unitPrice: Money;
  compareAtUnitPrice?: Money;
  image?: ImageAsset;
  availableStock: number;
}

export interface Cart {
  id: EntityId;
  userId?: EntityId;
  currency: CurrencyCode;
  items: CartItem[];
  appliedCouponCode?: string;
  updatedAt: IsoDateString;
}

export interface WishlistItem {
  productId: EntityId;
  variantId?: EntityId;
  addedAt: IsoDateString;
}

export interface Wishlist {
  id: EntityId;
  userId: EntityId;
  items: WishlistItem[];
  updatedAt: IsoDateString;
}

export type DiscountType = 'percentage' | 'fixed';

export interface CouponRule {
  code: string;
  type: DiscountType;
  /** Percentage (0-100) for 'percentage', minor currency units for 'fixed'. */
  value: number;
  minOrderMinor?: number;
  maxDiscountMinor?: number;
  startsAt?: IsoDateString;
  expiresAt?: IsoDateString;
  usageLimit?: number;
  usedCount?: number;
  active: boolean;
}

export interface PricingBreakdown {
  currency: CurrencyCode;
  itemCount: number;
  subtotal: Money;
  discount: Money;
  shipping: Money;
  tax: Money;
  total: Money;
  appliedCouponCode?: string;
}

export interface InventoryRecord {
  productId: EntityId;
  variantId?: EntityId;
  sku: string;
  onHand: number;
  reserved: number;
  lowStockThreshold: number;
  updatedAt: IsoDateString;
}

export interface InventorySummary {
  sku: string;
  productId: EntityId;
  variantId?: EntityId;
  onHand: number;
  reserved: number;
  available: number;
  lowStockThreshold: number;
  isLowStock: boolean;
  updatedAt: IsoDateString;
}

export type InventoryMovementType =
  | 'initial_stock'
  | 'restock'
  | 'manual_adjustment'
  | 'order_reservation'
  | 'reservation_release'
  | 'order_deduction'
  | 'return_restock'
  | 'damage_writeoff';

export interface InventoryMovementRecord {
  id: EntityId;
  sku: string;
  productId: EntityId;
  variantId?: EntityId;
  type: InventoryMovementType;
  deltaOnHand: number;
  deltaReserved: number;
  balanceOnHand: number;
  balanceReserved: number;
  reason: string;
  referenceId?: string;
  actorUserId?: EntityId;
  createdAt: IsoDateString;
}

export interface InventoryReservation {
  id: EntityId;
  orderId: EntityId;
  sku: string;
  quantity: number;
  expiresAt: IsoDateString;
  status: 'active' | 'committed' | 'released' | 'expired';
  reason?: string;
  actorUserId?: EntityId;
  releasedAt?: IsoDateString;
  committedAt?: IsoDateString;
}

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'packed'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'payment_failed'
  | 'return_requested'
  | 'returned'
  | 'refund_initiated'
  | 'refunded';

export type PaymentStatus =
  | 'pending'
  | 'authorized'
  | 'captured'
  | 'failed'
  | 'refund_pending'
  | 'refunded'
  | 'partially_refunded';

export interface OrderItemSnapshot {
  productId: EntityId;
  variantId?: EntityId;
  sku: string;
  name: string;
  variantName?: string;
  optionValues?: Record<string, string>;
  quantity: number;
  unitPrice: Money;
  lineTotal: Money;
  imageUrl?: string;
}

export interface Order {
  id: EntityId;
  orderNumber: string;
  userId: EntityId;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentProvider: PaymentProviderKey;
  items: OrderItemSnapshot[];
  shippingAddress: Address;
  billingAddress?: Address;
  pricing: PricingBreakdown;
  notes?: string;
  createdAt: IsoDateString;
  updatedAt: IsoDateString;
}

export interface CheckoutDraft {
  cartId: EntityId;
  shippingAddress: Address;
  billingAddress?: Address;
  paymentProvider: PaymentProviderKey;
  couponCode?: string;
  notes?: string;
  idempotencyKey: string;
}

export interface PaymentRecord {
  id: EntityId;
  orderId: EntityId;
  orderNumber: string;
  provider: PaymentProviderKey;
  providerOrderId?: string;
  providerPaymentId?: string;
  status: PaymentStatus;
  amount: Money;
  /** True ONLY for clearly labeled mock payment records (never represents real payment). */
  isMock: boolean;
  idempotencyKey: string;
  processedEventIds: string[];
  failureReason?: string;
  createdAt: IsoDateString;
  updatedAt: IsoDateString;
}

export interface OrderWithReservations extends Order {
  reservationIds: EntityId[];
  idempotencyKey: string;
  couponCode?: string;
}

export type ShipmentStatus =
  | 'pending'
  | 'label_created'
  | 'in_transit'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export interface ShipmentRecord {
  id: EntityId;
  orderId: EntityId;
  orderNumber: string;
  provider: 'mock' | 'shiprocket' | 'delhivery' | 'manual';
  trackingNumber?: string;
  status: ShipmentStatus;
  isMock: boolean;
  estimatedDeliveryAt?: IsoDateString;
  createdAt: IsoDateString;
  updatedAt: IsoDateString;
}
