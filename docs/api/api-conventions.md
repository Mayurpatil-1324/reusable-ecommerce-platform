# API Conventions

Base conventions for the Express backend (`apps/backend`, implemented starting Phase 3) and `@platform/api-client`:

## Versioning & Paths
- Public/authenticated API prefix: `/api/v1`
- Health endpoints: `GET /health/live`, `GET /health/ready` (DB readiness, config loaded; no secret leakage)
- Webhook endpoints: `/api/v1/webhooks/<provider>` (raw body parsing preserved for signature verification)
- Internal AI service calls: backend-to-FastAPI only (not exposed publicly to browsers)

## Response Envelope
Success:
```json
{
  "success": true,
  "data": {},
  "meta": {
    "requestId": "uuid"
  }
}
```
Error:
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable summary",
    "details": []
  },
  "meta": {
    "requestId": "uuid"
  }
}
```

## Pagination, Filtering & Sorting
- Default cursor or page/limit pagination (`page`, `limit` with strict max cap, e.g., `100`).
- Sorting via allowlisted field enums only (never raw client strings passed into MongoDB).
- Dynamic product filters validated against active category attribute definitions.

## Idempotency
- Order creation, payment initiation, and refund calls accept/require an `Idempotency-Key` header persisted per operation to prevent duplicate charges or duplicate orders on retry.

## Standard Status Codes
- `200` OK, `201` Created, `204` No Content
- `400` Bad Request / Validation, `401` Unauthenticated, `403` Unauthorized / `FEATURE_DISABLED`, `404` Not Found, `409` Conflict (stock/duplicate/idempotency mismatch), `422` Unprocessable Rule, `429` Rate Limited, `500` Internal Error (no stack trace in production)

## Phase 4 Catalog & Inventory Endpoints

| Method | Path | Auth / Permission | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/v1/categories` | Public | Active categories only |
| `GET` | `/api/v1/categories/hierarchy` | Public | Active parent-child tree |
| `GET` | `/api/v1/categories/admin` | `catalog:read` | All categories including inactive |
| `POST` | `/api/v1/categories` | `catalog:write` + CSRF | Validates unique slug, attribute keys, parent |
| `PATCH` | `/api/v1/categories/:id` | `catalog:write` + CSRF | Rejects self-parenting & cycles |
| `GET` | `/api/v1/products` | Public | Strictly `published` + `active`; strips `reservedStock` |
| `GET` | `/api/v1/products/slug/:slug` | Public | Strictly `published` + `active`; strips `reservedStock` |
| `GET` | `/api/v1/products/admin` | `catalog:read` | Full list including draft/archived |
| `GET` | `/api/v1/products/admin/:id` | `catalog:read` | Full admin product record |
| `POST` | `/api/v1/products` | `catalog:write` + CSRF | Validates category attrs, variant combos & unique SKUs |
| `PATCH` | `/api/v1/products/:id` | `catalog:write` + CSRF | Re-validates attrs, variants & SKUs |
| `PATCH` | `/api/v1/products/:id/status` | `catalog:write` + CSRF | Updates `status` / `publicationStatus` |
| `GET` | `/api/v1/inventory/:sku` | `inventory:write` | Expires stale reservations, returns summary + movements |
| `POST` | `/api/v1/inventory/adjust` | `inventory:write` + CSRF | Atomic adjustment with mandatory `reason` |
| `POST` | `/api/v1/inventory/reserve` | `inventory:write` + CSRF | Atomic reservation preventing overselling |
| `POST` | `/api/v1/inventory/release` | `inventory:write` + CSRF | Releases active reservation & records movement |
| `POST` | `/api/v1/inventory/commit` | `inventory:write` + CSRF | Deducts stock after confirmed payment |

*(Express 5 note: all validated query and path params are read from `req.validated?.query` / `req.validated?.params`.)*

## Running Tests

```powershell
# All offline unit, schema & API tests
npm.cmd test

# Optional live MongoDB integration tests (requires non-production replica set / standalone URI)
$env:TEST_MONGODB_URI="mongodb://127.0.0.1:27017"
npm.cmd test -- apps/backend/src/db/mongodb.integration.test.ts
```
