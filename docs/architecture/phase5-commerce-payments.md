# Phase 5: Cart, Wishlist, Checkout, Orders, Payments & Shipping

## 1. Payment Provider Strategy

| Provider | Status | Behavior |
| --- | --- | --- |
| `cod` | Active | Confirms order with `paymentStatus: 'pending'`; commits reserved stock on confirmation so reservations do not expire awaiting delivery. |
| `mock` | Dev/Test only | Explicitly marked `isMock: true` with warning labels; blocked (`403`) whenever `ALLOW_MOCK_PAYMENTS=false` (always enforced in `production`). Never represents real payment. |
| `razorpay` | Interface + HMAC webhook verifier only | **Razorpay SDK intentionally NOT installed yet.** Cryptographic HMAC-SHA256 webhook signature verification (`crypto.timingSafeEqual`) and webhook event idempotency (`processedEventIds`) are implemented and tested; `initiatePayment` fails loudly until credentials/SDK are approved. |

## 2. Checkout & Idempotency Rules

- `POST /api/v1/checkout/orders` **requires** an `Idempotency-Key` header (min 8 chars). Replays return `200` with `idempotentReplay: true` and the original order/payment.
- Prices, coupon discounts, and shipping fees are **always recalculated server-side** from authoritative catalog records—never from client request payloads.
- Inventory is reserved atomically per line item during checkout; if any later line fails, all prior reservations are rolled back immediately.
- Online payments (`mock` / `razorpay`) never transition an order to `confirmed` or `captured` from a frontend redirect—only from verified payment outcomes or signed webhooks.
- Multi-document transactions across orders, payments, reservations, and movement logs require a **MongoDB replica set** in staging/production.

## 3. Automatic Zero-Stock Inventory Initialization

- Creating a product in `ProductService` automatically calls `inventoryRepo.ensureSku` for the base SKU and every variant SKU (`onHand: 0, reserved: 0`).
- Updating a product preserves all existing `onHand` and `reserved` balances—it only initializes newly added SKUs.
- If inventory initialization fails partway through, the newly created product is deleted (rollback) so orphaned products without inventory records are not left behind.

## 4. Shipping Adapter

- `ShippingProviderAdapter` abstracts quoting and shipment creation.
- Default `createMockShippingAdapter()` is explicitly labeled `isMock: true` (free shipping ≥ ₹999, flat ₹79 below, generates `MOCK-<orderNumber>-<hex>` tracking IDs).
