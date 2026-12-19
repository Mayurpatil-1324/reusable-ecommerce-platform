# Product, Category & Inventory Architecture (Phase 4)

## 1. Generic Product Domain

One single `Product` model powers every retail vertical (`cosmetics`, `fashion`, `footwear`, `electronics`, etc.). Vertical differences live inside **store configuration `attributeDefinitions`** and **category `attributeKeys`**, validated at runtime with Zod v4 (`buildAttributeSchema`).

### Example: Cosmetics vs. Future Electronics

**Cosmetics (`skin-care`):**
```json
{
  "name": "Botanical Hydration Serum",
  "slug": "botanical-hydration-serum",
  "categorySlug": "skin-care",
  "sku": "BHS-BASE",
  "basePrice": { "amountMinor": 249900, "currency": "INR" },
  "attributes": {
    "skinType": ["dry", "normal"],
    "concerns": ["dryness", "dullness"],
    "ingredients": ["Verified INCI list entered by admin"],
    "volume": "30ml"
  },
  "variants": [
    { "id": "v-30", "sku": "BHS-30ML", "name": "30 ml", "optionValues": { "volume": "30ml" } },
    { "id": "v-50", "sku": "BHS-50ML", "name": "50 ml", "optionValues": { "volume": "50ml" } }
  ]
}
```

**Future Electronics (`audio`, zero schema changes):**
```json
{
  "name": "Wireless Studio Headphones",
  "slug": "wireless-studio-headphones",
  "categorySlug": "audio",
  "sku": "WSH-BASE",
  "basePrice": { "amountMinor": 1299900, "currency": "INR" },
  "attributes": {
    "model": "WSH-400",
    "warranty": "12 months",
    "connectivity": ["Bluetooth 5.3", "USB-C"]
  },
  "variants": [
    { "id": "v-blk", "sku": "WSH-400-BLK", "name": "Matte Black", "optionValues": { "color": "Black" } }
  ]
}
```

No separate `CosmeticsProduct` or `ElectronicsProduct` collections exist.

## 2. Category Hierarchy

- Categories support parent-child relationships (`parentId`), unique lowercase `slug`, sort `order`, `active` flag, SEO metadata, image asset references, and `attributeKeys`.
- `validateCategoryHierarchy`, `wouldCreateCategoryCycle`, and `buildCategoryTree` (in `@platform/product-engine`) reject self-parenting, missing parents, duplicate slugs, and circular chains.
- Cosmetics core hierarchy is seeded idempotently via `seedCategoriesFromStoreConfig`: `hair-care`, `face-care`, `skin-care`, `body-care`, `makeup`, `beauty-essentials`.

## 3. Inventory Lifecycle & Concurrency Strategy

Every SKU maintains a dedicated `Inventory` record (`onHand`, `reserved`, `lowStockThreshold`), an immutable `InventoryMovement` audit ledger, and `StockReservation` records.

```mermaid
stateDiagram-v2
  [*] --> Restocked: initial_stock / restock
  Restocked --> Reserved: reserve (atomic onHand - reserved >= qty)
  Reserved --> Committed: commit (ONLY after confirmed payment)
  Reserved --> Released: release (cancellation / failure)
  Reserved --> Expired: expireStaleReservations (TTL elapsed)
  Committed --> [*]
```

**Critical invariants:**
- `available = onHand - reserved >= 0` is enforced atomically in MongoDB via `$expr` conditional updates inside `findOneAndUpdate`.
- Visiting checkout does **not** deduct stock. Stock is reserved temporarily with `expiresAt` and deducted (`commit`) **only** after backend-verified payment confirmation.
- Every adjustment, reservation, release, expiry, and deduction writes an immutable `InventoryMovement` entry with `reason`, `referenceId`, `actorUserId`, and post-operation balances.
- **Replica-set requirement:** Single-document atomic `$expr` updates guarantee no overselling per SKU on standalone or replica-set MongoDB. Multi-document atomic workflows across `Order` + `Inventory` + `StockReservation` + `InventoryMovement` (wired during Phase 5 checkout) **require a MongoDB replica set** for multi-document transactions.

## 4. Image Storage Abstraction

`apps/backend/src/adapters/storage/image-storage.adapter.ts` defines the provider-independent `ImageStorageAdapter` contract and metadata validation (`image/jpeg`, `image/png`, `image/webp`, `image/avif`, max `5 MiB`, max `4096×4096px`). No binary images are stored in MongoDB. The default `createUnconfiguredImageStorageAdapter()` intentionally throws rather than pretending uploads succeeded; Cloudinary integration is deferred to a later phase.
