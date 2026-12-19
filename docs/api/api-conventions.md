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
