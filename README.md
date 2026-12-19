# Reusable Config-Driven Hybrid E-Commerce Platform

Enterprise-style, modular monolith e-commerce platform built to power multiple independent client websites from a single shared monorepo.

- **First client implementation:** Premium luxury cosmetics & skincare e-commerce store
- **Target verticals:** Cosmetics & skincare, clothing & fashion, shoes & footwear, electronics, beauty & lifestyle, general retail
- **Operating model (initial):** Independent client deployments with isolated databases, environments, credentials, and domains (not a multi-tenant SaaS yet; SaaS extension points are documented)

## Fixed Architecture Decisions

| Concern | Decision |
| --- | --- |
| Architecture | Modular Monolith |
| Repository | Monorepo (`npm` workspaces) |
| Customer Storefront | React + Vite (`apps/storefront`) |
| Admin Dashboard | Separate React + Vite (`apps/admin`) |
| Backend API | Node.js + Express (`apps/backend`) |
| Database | MongoDB + Mongoose (separate database per client) |
| AI Service | Separate Python + FastAPI service (`apps/ai-service`) |
| Customization | Config-driven (`store-configs/<client>/`) |
| Shared UI & Themes | Reusable component library (`packages/ui`) + token theme engine (`packages/theme-engine`) |
| Homepage | Config-driven section builder (`packages/page-builder`) |
| Media Storage | Cloudinary adapter |
| Payments | Razorpay adapter + clearly labeled mock provider + COD |
| Deployment | Independent client deployments |

## Repository Layout

```text
reusable-ecommerce-platform/
  apps/
    storefront/        # Customer-facing React + Vite app
    admin/             # Separate Admin React + Vite app
    backend/           # Node.js + Express modular monolith API
    ai-service/        # Separate Python + FastAPI AI service (Phase 8)
  packages/
    shared-types/      # Shared TypeScript contracts & enums
    validation/        # Runtime schemas (config, API, attributes)
    theme-engine/      # Design tokens, CSS variables, theme registry
    page-builder/      # Config-driven section registry & renderer contract
    ui/                # Brand-agnostic accessible UI primitives
    product-engine/    # Generic product/variant/attribute domain logic
    ecommerce-core/    # Core cart, pricing, order state machine & feature helpers
    api-client/        # Typed HTTP client for storefront & admin
  store-configs/
    cosmetics/         # Client #1 configuration (luxury cosmetics)
    fashion/           # Validation client #2 configuration (Phase 12)
  deployment/
    docker/            # Container definitions (Phase 11)
    environments/      # Secret-free .env.example templates per app
    scripts/           # Independent client build/deploy helpers (Phase 11)
  docs/
    architecture/      # Blueprint, monorepo, ADRs, roadmap, config strategy
    database/          # MongoDB strategy, schema conventions, migrations
    api/               # API conventions, auth/payment/webhook contracts
    security/          # Security & privacy baseline
    deployment/        # Independent client deployment & onboarding strategy
  tests/               # Cross-package integration, config, E2E suites
  scripts/             # Workspace automation & verification scripts
```

## Current Status

**Phase 1 — Foundation Complete (awaiting approval for Phase 2).**

Only the monorepo skeleton, architecture documentation, environment templates, and workspace verification script exist. No storefront UI, admin UI, product engine logic, payment providers, or AI code have been implemented yet.

## Documentation Index

- [Architecture Blueprint](docs/architecture/architecture-blueprint.md)
- [Monorepo Structure](docs/architecture/monorepo-structure.md)
- [Technology Decisions](docs/architecture/technology-decisions.md)
- [Implementation Roadmap](docs/architecture/implementation-roadmap.md)
- [Configuration Strategy](docs/architecture/configuration-strategy.md)
- [Database Strategy](docs/database/database-strategy.md)
- [Deployment Strategy](docs/deployment/deployment-strategy.md)
- [Security Baseline](docs/security/security-baseline.md)
- [API Conventions](docs/api/api-conventions.md)

## Local Verification (Phase 1)

On Windows PowerShell where script execution policy restricts `npm.ps1`, use `npm.cmd`:

```powershell
node scripts/verify-workspace.mjs
npm.cmd query .
```
