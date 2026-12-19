# Technology Decisions (ADR Summary)

Fixed choices from the master specification are respected without deviation. Implementation-level selections within those constraints are recorded below with rationale and tradeoffs.

## Fixed Stack Decisions

| ADR | Area | Decision | Rationale |
| --- | --- | --- | --- |
| ADR-001 | Architecture | Modular Monolith | Clean module boundaries and reusable packages without premature distributed-system overhead. |
| ADR-002 | Repository | Single Monorepo | One source of truth for shared core, UI, themes, and versioned releases across clients. |
| ADR-003 | Storefront | React + Vite | Fast HMR, static bundle output suitable for independent CDN/static hosting. |
| ADR-004 | Admin | Separate React + Vite App | Isolates admin bundle, routes, security posture, and deployment from public storefront. |
| ADR-005 | Backend | Node.js + Express | Mature ecosystem, straightforward middleware pipeline for auth, RBAC, webhooks, adapters. |
| ADR-006 | Database | MongoDB + Mongoose (DB per client) | Flexible attribute maps for generic products while enforcing strict client data isolation. |
| ADR-007 | AI Service | Separate Python + FastAPI | Leverages Python AI/ML/vision ecosystem while keeping core commerce decoupled from AI. |
| ADR-008 | Storage | Cloudinary Adapter | Optimized image transforms/CDN behind a replaceable adapter interface. |
| ADR-009 | Payments | Razorpay Adapter + Mock Provider + COD | Production Indian gateway + safe non-live testing provider, both behind one interface. |
| ADR-010 | Deployment | Independent Client Deployments | Zero blast radius across clients; independent domains, DBs, secrets, and credentials. |

## Implementation Decisions for Phase 2+ (Proposed — Confirm Before Phase 2)

| ADR | Area | Proposal | Rationale / Tradeoff |
| --- | --- | --- | --- |
| ADR-011 | Language | **TypeScript (strict)** for all JS/TS apps & packages | End-to-end type safety across config schemas, product engine, API client, and UI; minor build step overhead. |
| ADR-012 | Workspace Manager | **`npm` workspaces** | Already installed (`npm 11.20.0`); avoids requiring `pnpm` installation. Note: on Windows PowerShell default policy, use `npm.cmd`. |
| ADR-013 | Runtime Validation | **Zod** (in `@platform/validation`) | Single source of truth for runtime validation + TS types across backend, storefront, admin, and store configs. |
| ADR-014 | Styling Strategy | **CSS Custom Properties (from `@platform/theme-engine`) + modular CSS / utility layer** | Theme switching requires zero JS bundle rebuilds; keeps `@platform/ui` dependency-light and brand-agnostic. (Exact choice: CSS Modules vs Tailwind v4 to confirm in Phase 2.) |
| ADR-015 | Testing Stack | **Vitest** (unit/integration), **Supertest** (API), **Playwright** (E2E) | Fast Vite-native test runner; consistent TS support across packages. |
| ADR-016 | Logging & Security Middleware | **Pino** (structured logs), **Helmet**, **CORS allowlist**, **express-rate-limit** | Standard production Express baseline without bloat. |
| ADR-017 | Node.js Version Compatibility | **Target LTS (Node 22/24) in CI/Docker; verify against local Node `v26.13.1`** | Local machine currently runs Node `v26.13.1`, which is newer than typical LTS; dependency compatibility will be checked explicitly during Phase 2/3 installs. |
| ADR-018 | Python Runtime for AI Service | **Python 3.12+ (local install or Docker)** | Currently only the inaccessible Windows Store stub exists on this workstation. Must be resolved before Phase 8 (does not block Phases 2–7). |
| ADR-019 | Backend Module System | **ESM (`"type": "module"`) across JS/TS packages** | Aligns cleanly with Vite, Vitest, modern Node, and clean tree-shaking. |

## Decisions Explicitly Deferred

- Vector search provider selection (Phase 8: MongoDB Atlas Vector Search vs Qdrant/pgvector adapter).
- Email / OTP / WhatsApp / Shipping concrete vendor bindings (Phase 5+: adapter interfaces first, mock providers for local dev).
- State management library for storefront/admin (Phase 6/7: React Context + TanStack Query recommended for server state).
