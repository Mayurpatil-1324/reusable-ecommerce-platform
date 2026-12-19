# Deployment Strategy

## 1. Independent Client Deployment Model

Every client operates as a completely isolated deployment built from the **same versioned monorepo release tag**:

| Component | Per-Client Independence |
| --- | --- |
| Customer Storefront (`apps/storefront`) | Separate build artifact, static/CDN host, domain, `VITE_*` public env |
| Admin Dashboard (`apps/admin`) | Separate build artifact, restricted domain/subdomain, `VITE_*` public env |
| Backend API (`apps/backend`) | Separate Node.js process/container, API domain, secret env vars |
| MongoDB Database | Dedicated database + least-privilege DB user |
| AI Service (`apps/ai-service`) | Optional per-client container/service (deployed only when AI flags enabled) |
| External Accounts | Client's own Cloudinary folder/account, Razorpay keys, email/shipping creds |

## 2. Build & Release Flow

1. Tag a tested release in the shared monorepo (e.g., `v1.2.0`).
2. Select client configuration (`CLIENT_ID=cosmetics`).
3. Validate store configuration against `@platform/validation`.
4. Run database migrations against that client's DB (staging first, then production with backup).
5. Build `storefront` and `admin` with client-specific public env vars (zero secrets).
6. Deploy `backend` (and optionally `ai-service`) with client-specific secrets from the host secret manager.
7. Run smoke checks (health endpoint, config version, DB connectivity, payment webhook readiness).

## 3. Environment Separation

Each client maintains separate environments:
- `development` (local dev, mock payment/email/OTP adapters allowed)
- `staging` (production-like replica set MongoDB, Razorpay test mode)
- `production` (live keys only, mock providers disabled, strict CORS/CSRF/cookies)

Secret-free templates live in `deployment/environments/`. Real `.env` files are gitignored and never committed.

## 4. Onboarding a New Client (Zero Code Forking)

1. Add `store-configs/<new-client>/` matching the validated config schema.
2. Provision a dedicated MongoDB database and external provider credentials.
3. Populate client secrets in the deployment environment (from `deployment/environments/*.env.example`).
4. Run DB migrations and optional initial catalog seed.
5. Deploy storefront, admin, backend (and AI service if enabled) pointing to the client config & release tag.
6. Run smoke tests and config-specific E2E checks before DNS cutover.

## 5. Planned Artifacts (Phase 11)

- `deployment/docker/` — Dockerfiles for `backend`, `ai-service`, and static Nginx configs for `storefront`/`admin`.
- `deployment/scripts/` — Client validation, build, migration, and release helper scripts.
- Full Client Onboarding Guide, Deployment Guide, and Rollback/Backup Runbook.
