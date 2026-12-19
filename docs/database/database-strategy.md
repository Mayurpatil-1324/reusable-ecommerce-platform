# Database Strategy (MongoDB + Mongoose)

## 1. Isolation Strategy

- **One independent MongoDB database per client.**
- Every client deployment provides its own `MONGODB_URI` pointing exclusively to that client's database, using least-privilege credentials (read/write only on its own DB).
- The Python FastAPI AI service **never** connects directly to MongoDB. All data access is brokered through the Node.js backend after auth, RBAC, consent, and feature-flag checks.

## 2. Schema Design Principles

- **Single Generic Product Model:** Cosmetics, fashion, footwear, and electronics share one `Product` collection plus `ProductVariant` records (with variant-specific SKU, price, stock, images) and a validated `attributes` map governed by category attribute schemas. No vertical-specific `CosmeticsProduct` or `ClothingProduct` models.
- **Embed vs. Reference based on access patterns:**
  - *Embed:* Small, bounded subdocuments always read with parent (e.g., address snapshots inside `Order`, SEO metadata inside `Product`, `ProductImage` metadata arrays where bounded, `OrderItem` immutable snapshots for historical accuracy).
  - *Reference:* Unbounded, independently queried, or frequently updated entities (`Review`, `StockHistory`, `Order`, `Payment`, `AIMessage`, `AuditLog`, `ProductVariant` when high-cardinality).
- **Avoid over-collectioning:** Logical concepts that are always bounded inside a parent document do not require standalone collections unless indexing, pagination, or independent lifecycle justifies it.
- **Immutable order snapshots:** `Order` stores product name, SKU, variant labels, unit price, tax, discount, and image URL at purchase time so later catalog edits never alter historical orders.
- **Concurrency & Overselling Prevention:** Use MongoDB transactions (replica set required in staging/production) and atomic conditional stock decrements when reserving/releasing inventory during checkout and payment failures/cancellations.

## 3. Planned Domain Model Groups

| Group | Models / Collections | Notes |
| --- | --- | --- |
| Identity & Access | `User`, `Role`, `Permission`, `Session`, `Address`, `NotificationPreference` | Core auth/RBAC; sessions support token revocation |
| Generic Catalog | `Product`, `Category`, `Brand`, `ProductVariant`, `ProductBundle`, `ProductQuestion` | Images embedded/referenced with Cloudinary public IDs |
| Shopping & Fulfillment | `Cart`, `Wishlist`, `Order`, `Payment`, `Shipment`, `Inventory`, `StockHistory`, `Return`, `Refund` | `CartItem`/`WishlistItem`/`OrderItem`/`ReturnItem` embedded or referenced by growth pattern |
| Engagement & Marketing | `Review` (with media refs), `Coupon`, `Campaign`, `Banner`, `Newsletter`, `Notification`, `SupportTicket`, `LoyaltyAccount`, `LoyaltyTransaction`, `Referral`, `GiftCard`, `RecentlyViewed`, `CustomerPreference`, `SearchHistory` | Loyalty/referral/gift cards optional & feature-gated |
| Audit & Compliance | `AuditLog`, `SchemaMigration` | Tracks admin mutations, consent events, and DB version |
| Optional Subscriptions | `Subscription` | Deferred extension point (not required for MVP) |
| Optional Cosmetics / AI | `SkinProfile`, `HairProfile`, `SkinAnalysis`, `HairAnalysis`, `BeautyRoutine`, `BeautyProgress`, `VirtualTryOnHistory`, `AIConversation`, `AIMessage`, `AIRecommendation`, `AIUsageLog`, `ProductEmbedding`, `ReviewSummary` | Created/used only when corresponding features are enabled; personal images require consent + deletion workflow |

*(Exact Mongoose schemas, indexes, and embedding boundaries will be finalized before creating each model in Phases 3, 4, 5, and 8.)*

## 4. Indexing Strategy

- Unique indexes on `User.email`, `Category.slug`, `Brand.slug`, `Product.slug`, `ProductVariant.sku`, `Order.orderNumber`, `Coupon.code`, idempotency keys (`Payment`/`Order`).
- Compound indexes matching storefront query patterns: `{ status: 1, categoryId: 1, basePrice: 1 }`, `{ userId: 1, createdAt: -1 }`, `{ productId: 1, status: 1, createdAt: -1 }`.
- TTL indexes for expired `Session` records, password reset tokens, and temporary reservation records where appropriate.
- Text index (initial) on product name/tags/brand/description; vector search deferred to Phase 8 adapter.

## 5. Schema Versioning & Migrations

- Track applied migrations in a `SchemaMigration` collection (`version`, `name`, `appliedAt`, `checksum`).
- Migrations live under `apps/backend/src/db/migrations/` as idempotent, ordered scripts (`0001_...`, `0002_...`).
- Each client database runs migrations independently as part of its deployment pipeline—never automatically on arbitrary request traffic.
- Document rollback notes for every destructive or data-backfilling migration.

## 6. Future Multi-Tenant / SaaS Migration Notes

Moving from separate per-client databases to a shared multi-tenant cluster is **not automatic**:
- Separate databases give strong physical isolation today.
- A future SaaS move would require either: (a) a pooled multi-DB connection manager retaining DB-per-tenant (recommended for enterprise isolation), or (b) a planned ETL adding a required `tenantId` discriminator to every collection and compound index.
- Either path requires strict tenant scoping enforced at the repository/middleware layer and automated cross-tenant leakage tests.

## 7. Phase 4 Implemented Models & Indexes

| Model | Collection | Key Indexes | Notes |
| --- | --- | --- | --- |
| `Category` | `categories` | `slug` (unique), `parentId`, `active`, `{ active: 1, parentId: 1, order: 1 }` | Parent-child hierarchy; cycle prevention in service layer |
| `Product` | `products` | `slug` (unique), `sku` (unique), `variants.sku` (unique + sparse), `{ publicationStatus: 1, status: 1, categorySlug: 1, 'basePrice.amountMinor': 1 }`, `{ publicationStatus: 1, status: 1, createdAt: -1 }`, `tags`, text index (`name`, `description`, `tags`, `brandName`) | Single generic product collection across all business types |
| `Inventory` | `inventories` | `sku` (unique), `productId`, `{ onHand: 1, reserved: 1, lowStockThreshold: 1 }` | Atomic `$expr` updates prevent negative available stock |
| `InventoryMovement` | `inventory_movements` | `sku`, `productId`, `referenceId`, `{ sku: 1, createdAt: -1 }` | Immutable audit trail for every stock mutation |
| `StockReservation` | `stock_reservations` | `{ sku: 1, status: 1, expiresAt: 1 }`, `{ orderId: 1, status: 1 }` | Supports safe expiry sweeps without permanent stock lock |

*(Multi-document transactions spanning orders, payments, reservations, and movement logs require a MongoDB replica set in staging/production and Phase 5 checkout testing.)*

## 8. Phase 5 Implemented Models & Indexes

| Model | Collection | Key Indexes | Notes |
| --- | --- | --- | --- |
| `Cart` | `carts` | `userId` (unique) | Per-customer shopping cart with coupon code ref |
| `Wishlist` | `wishlists` | `userId` (unique) | Feature-gated (`wishlist`) customer saved items |
| `Coupon` | `coupons` | `code` (unique, uppercase), `active` | Usage limits checked atomically via `$expr` |
| `Order` | `orders` | `orderNumber` (unique), `idempotencyKey` (unique), `{ userId: 1, createdAt: -1 }`, `{ status: 1, createdAt: -1 }` | Immutable `items`, `pricing`, and `shippingAddress` snapshots |
| `Payment` | `payments` | `idempotencyKey` (unique), `orderId`, `{ provider: 1, providerOrderId: 1 }` (sparse) | `processedEventIds` array guarantees webhook idempotency; `isMock` marks test payments |
| `Shipment` | `shipments` | `orderId` | Provider-independent tracking record (`isMock` marks mock shipments) |
