# Monorepo Structure

## Tooling Choice: `npm` Workspaces

`npm` workspaces (shipped with the installed Node/npm runtime) is chosen for Phase 1 because:
- Zero additional global package manager installation is required (`pnpm` and `yarn` are not installed on this workstation).
- Workspaces cleanly isolate `apps/` and `packages/` while sharing a single root lockfile once dependencies are added.
- We explicitly list JS/TS apps in root `package.json`:
  ```json
  "workspaces": [
    "apps/storefront",
    "apps/admin",
    "apps/backend",
    "packages/*"
  ]
  ```
  `apps/ai-service` is intentionally excluded from `npm` workspaces because it is a Python + FastAPI service managed with Python tooling (`venv` / `pip` or `pyproject.toml`).

## Directory Responsibilities

| Path | Responsibility | Runtime | Phase Active |
| --- | --- | --- | --- |
| `apps/storefront` | Customer-facing storefront SPA (React + Vite) | Browser | Phase 7 (scaffolded Phase 1) |
| `apps/admin` | Separate role-protected admin dashboard SPA (React + Vite) | Browser | Phase 6 (scaffolded Phase 1) |
| `apps/backend` | Modular monolith REST API, auth, RBAC, DB, adapters | Node.js | Phase 3+ (scaffolded Phase 1) |
| `apps/ai-service` | Isolated AI API (beauty assistant, analysis, search, insights) | Python/FastAPI | Phase 8 (docs only Phase 1) |
| `packages/shared-types` | Shared TypeScript interfaces, DTOs, enums, error shapes | Shared | Phase 2 |
| `packages/validation` | Runtime schemas (store config, env, API DTOs, attributes) | Shared | Phase 2 |
| `packages/theme-engine` | Design tokens, presets, CSS variable generator, ThemeProvider | Browser/Shared | Phase 2 |
| `packages/page-builder` | Section registry, schema validation, config-driven renderer | Browser | Phase 2 / 7 |
| `packages/ui` | Accessible, brand-agnostic UI component library | Browser | Phase 2 |
| `packages/product-engine` | Generic product/variant/price/attribute helpers & filter logic | Shared | Phase 2 / 4 |
| `packages/ecommerce-core` | Cart totals, coupon rules, order state machine, feature flags | Shared | Phase 2 / 5 |
| `packages/api-client` | Typed fetch wrapper (cookies, CSRF header, errors, idempotency) | Browser/Node | Phase 2 / 3 |
| `store-configs/cosmetics` | Client #1 public configuration & category attribute schemas | Config JSON/TS | Phase 2 / 9 |
| `store-configs/fashion` | Client #2 configuration to prove reusability | Config JSON/TS | Phase 12 |
| `deployment/docker` | Dockerfiles and compose templates for independent deploys | DevOps | Phase 11 |
| `deployment/environments` | Secret-free `.env.example` templates per service | Config | Phase 1+ |
| `deployment/scripts` | Client build, validation, release, and migration runners | Node/Shell | Phase 11 |
| `docs/` | Architecture, DB, API, security, deployment documentation | Docs | Continuous |
| `tests/` | Cross-app integration, config validation, and E2E test suites | Node/Browser | Phase 10 / 12 |
| `scripts/` | Monorepo utility scripts (Phase 1: `verify-workspace.mjs`) | Node.js | Phase 1+ |

## Workspace Package Naming Convention

All internal JS/TS workspace packages use the `@platform/` scope:
- `@platform/storefront`
- `@platform/admin`
- `@platform/backend`
- `@platform/shared-types`
- `@platform/validation`
- `@platform/theme-engine`
- `@platform/page-builder`
- `@platform/ui`
- `@platform/product-engine`
- `@platform/ecommerce-core`
- `@platform/api-client`

Every package has a single, clear responsibility matching the fixed architecture decisions—no filler packages.
