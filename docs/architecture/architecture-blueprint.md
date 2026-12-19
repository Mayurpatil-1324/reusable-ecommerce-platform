# Architecture Blueprint

## 1. Purpose & Design Goals

This platform is a **reusable, config-driven, modular monolith** engineered to launch independent client e-commerce websites from one shared codebase. The first client is a premium luxury cosmetics storefront; subsequent clients (clothing/fashion, footwear, electronics, lifestyle) reuse the core platform via configuration and optional vertical extension modules rather than code forks.

**Non-goals in the initial release:**
- No SaaS self-service onboarding, subscription billing, or shared multi-tenant runtime.
- No microservices sprawl beyond the single isolated Python FastAPI AI service.
- No arbitrary JS/HTML execution from store configuration.
- No hardcoding of client brand identity inside shared packages.

## 2. Layered System Architecture

```mermaid
flowchart TD
  subgraph ClientApps["Client Web Applications (Independent Deployments)"]
    SF["Storefront (React + Vite)"]
    AD["Admin Dashboard (React + Vite)"]
  end

  subgraph SharedPackages["Shared Reusable Packages"]
    UI["@platform/ui"]
    TE["@platform/theme-engine"]
    PB["@platform/page-builder"]
    AC["@platform/api-client"]
    EC["@platform/ecommerce-core"]
    PE["@platform/product-engine"]
    VL["@platform/validation"]
    ST["@platform/shared-types"]
  end

  CFG["store-configs/<client>/ (Public Config + Attribute Definitions)"]

  subgraph Backend["Backend Modular Monolith (Node.js + Express)"]
    API["HTTP API Layer (Auth, RBAC, Rate Limit, Feature Guards)"]
    CORE["Core Commerce Modules (Catalog, Cart, Orders, Payments, Inventory, CMS, Marketing)"]
    EXT["Optional Vertical Extensions (Cosmetics / Fashion)"]
    ADAPTERS["Integration Adapters (Cloudinary, Razorpay, MockPay, Email, OTP, WhatsApp, Shipping, AI)"]
  end

  DB[("MongoDB (Dedicated DB per Client)")]
  AI["AI Service (Python + FastAPI, Isolated)"]
  EXTSVC["External Providers (Cloudinary, Razorpay, OpenAI, Email/OTP/Shipping)"]

  SF --> UI & TE & PB & AC & CFG
  AD --> UI & TE & AC & CFG
  UI --> TE
  PB --> UI
  AC --> ST
  EC --> PE & ST & VL
  PE --> ST & VL

  SF -- "HTTPS + HTTP-only Cookies" --> API
  AD -- "HTTPS + HTTP-only Cookies + RBAC" --> API
  API --> CORE
  API --> EXT
  CORE --> EC & PE & VL & ST
  EXT --> CORE
  CORE --> ADAPTERS
  API --> DB
  ADAPTERS -- "Authenticated Minimal Payload" --> AI
  ADAPTERS --> EXTSVC
  AI --> EXTSVC
```

### Architectural Layers

1. **Core E-Commerce Engine (`apps/backend` + `packages/ecommerce-core`)**:
   - Auth, RBAC, users, sessions, addresses
   - Generic product catalog, categories, brands, variants, attributes, bundles
   - Cart, wishlist, checkout, orders, payments, refunds, returns, shipments
   - Inventory reservation/ledger (`StockHistory`), coupons, campaigns, banners, CMS
   - Reviews, Q&A, notifications, support tickets, loyalty, referrals, gift cards, analytics, audit logs
   - **Strict boundary:** Core modules never import cosmetics-specific or fashion-specific modules.

2. **Theme Engine (`packages/theme-engine`)**:
   - Design tokens serialized to CSS custom properties (`--color-*`, `--font-*`, `--space-*`, `--radius-*`, `--shadow-*`).
   - Supports presets (e.g., `luxury`, `editorial`, `minimal`) plus safe client token overrides validated against schema.
   - Zero hardcoded brand names, logos, or hex palettes inside `packages/ui`.

3. **Page Builder / Homepage Sections (`packages/page-builder`)**:
   - Allowlisted registry of React section components (Hero, Promo Banner, Category Grid, Featured/Trending/Best Seller/New Arrival rails, Collections, Testimonials, Newsletter, Brand Showcase, Editorial, Custom Promo).
   - Store config controls order, visibility, supported layout variant enum, and typed content payload.
   - Disallows arbitrary HTML/JS injection from JSON config.

4. **Business-Specific Extensions (Optional & Feature-Gated)**:
   - **Cosmetics extension:** Skin/hair profiles & quizzes, skin/hair analysis, ingredient checker/compatibility, AM/PM routine builder, progress tracking, shade finder, virtual try-on.
   - **Fashion extension (future / Phase 12):** Size guide, fit guide, fabric info, outfit recommendations.
   - Every extension endpoint is guarded server-side by the client's `features` flags **and** user permissions.

5. **External Integration Adapters (`apps/backend/src/adapters/*`)**:
   - Interface-driven adapters for Cloudinary, Razorpay, Mock Payment Provider, Email, OTP, WhatsApp, Shipping, AI Service, and Vector Search.
   - Providers are selected per client via backend environment variables & validated configuration.
   - Mock providers are explicitly labeled and blocked from accidental production use unless explicitly permitted in config.

6. **Isolated AI Service (`apps/ai-service`, Phase 8)**:
   - Python + FastAPI service exposing typed internal HTTP endpoints authenticated via shared service secret (HMAC/bearer token from backend env).
   - **No direct MongoDB access.** The Node.js backend authenticates, authorizes, checks consent & feature flags, and sends only the minimal required payload.
   - **Graceful degradation:** Cart, checkout, payment, and order flows never depend on AI availability.
   - **Safety & compliance:** Cosmetic guidance only (no medical diagnosis); explicit consent required before analyzing personal images; admin approval required before publishing AI-generated copy/claims.

## 3. Dependency Rules

- `packages/shared-types` has zero internal workspace dependencies.
- `packages/validation` may depend only on `shared-types` (plus schema library).
- `packages/product-engine` and `packages/ecommerce-core` may depend on `shared-types` and `validation` (never React or Express).
- `packages/theme-engine`, `packages/ui`, `packages/page-builder` are browser-safe and must not import Node-only or backend modules.
- `packages/api-client` depends only on `shared-types` (browser- and Node-safe HTTP layer).
- `apps/storefront` and `apps/admin` must **never** import from `apps/backend` or read secret environment files.
- `apps/backend` core modules must **never** import vertical extension modules directly; extensions register routes/hooks through a feature-gated module loader.

## 4. Future SaaS Extension Points (Not Implemented Yet)

The following boundaries are preserved so a future migration to SaaS does not require rewriting core commerce logic:

1. **Tenant Context Abstraction:** Backend services accept a `storeContext` (`storeId`, validated feature flags, currency, config version) resolved once per request. Today it resolves from the single-client deployment config; later it can resolve from a tenant lookup.
2. **Database Connection Factory:** Mongoose connection initialization is centralized behind a connection manager so future multi-DB pooling or scoped tenant connections remain isolated in one module.
3. **Entitlement / Feature Guard:** Middleware `requireFeature('featureKey')` already separates feature availability from RBAC roles, mapping naturally to future plan entitlements.
4. **Domain / Storefront Resolution:** Frontend receives a public runtime config object instead of hardcoding domains, enabling future custom-domain routing.
5. **Central Platform Admin & Billing:** Not built now; keep client-level admin isolated from any future control-plane API.
