# Configuration Strategy

## 1. Public Config vs. Secret Environment Variables

Store configuration is strictly split into two channels:

1. **Public Store Configuration (`store-configs/<client>/`)** — safe for storefront & admin bundles and public API responses:
   - `schemaVersion` (semver / integer version for safe migrations)
   - `storeId`, `storeName`, `businessType` (e.g., `cosmetics`, `fashion`, `footwear`, `electronics`)
   - Branding: logo references, favicon, tagline, contact details, social links
   - Theme preset & validated token overrides (colors, typography, radii, spacing, layout density)
   - Localization: `currency`, `locale`, supported languages
   - Navigation menus, header/footer configuration
   - Homepage sections: ordered allowlisted section array with `id`, `type`, `visible`, `variant`, and typed `content`
   - Product display preferences & category configuration
   - Dynamic category attribute definitions (used by both validation & dynamic filter UI)
   - Feature flags (e.g., `wishlist`, `reviews`, `coupons`, `beautyAI`, `skinAnalysis`, `hairAnalysis`, `sizeGuide`)
   - Non-secret integration identifiers (e.g., active payment provider key names like `["razorpay", "cod"]`, shipping mode)
   - SEO defaults (title template, description, OpenGraph image)

2. **Secret Environment Configuration (`.env` / platform secret manager)** — **never** committed or exposed to frontend:
   - MongoDB connection URI (dedicated DB per client)
   - Session/JWT signing secrets, CSRF secrets
   - Razorpay Key Secret & Webhook Secret
   - Cloudinary API Secret
   - Email / OTP / WhatsApp / Shipping credentials
   - OpenAI / AI provider keys & internal AI service HMAC secret

## 2. Validation, Defaults & Versioning

- Every store configuration passes through `@platform/validation` (Zod schema in Phase 2) at **build time** (frontend) and **startup time** (backend). Invalid configs fail fast with actionable error messages.
- Sensible platform defaults exist for optional fields (typography fallback, pagination limits, empty social links).
- `configVersion` / `schemaVersion` supports explicit up-migration helpers when the platform introduces new fields so older client configs do not break on upgrade.
- Environment overrides (development / staging / production) control URLs, mock-provider flags, logging levels, and strictness without duplicating the base client configuration.

## 3. Server-Side Feature Enforcement

Hiding UI elements in React is UX only—not security.

- The backend exposes a `requireFeature(featureKey)` middleware tied to the validated active client configuration.
- Disabled features return `403 Forbidden` (or `404` where hiding feature presence is preferred) with a structured error code (`FEATURE_DISABLED`).
- Core commerce endpoints (products, cart, checkout, orders, payments) remain available regardless of optional vertical flags.

## 4. Safety Rules for Dynamic Config

- Homepage sections map exclusively to allowlisted component keys inside `@platform/page-builder`.
- No `eval`, `dangerouslySetInnerHTML` from untrusted config, or dynamic script URLs are allowed.
- Rich editorial text uses structured content blocks or sanitized markdown rendered safely.

## 5. Illustrative Example (Non-Final)

```json
{
  "schemaVersion": 1,
  "storeId": "cosmetics-001",
  "storeName": "Example Luxury Cosmetics",
  "businessType": "cosmetics",
  "theme": {
    "preset": "luxury"
  },
  "currency": "INR",
  "locale": "en-IN",
  "features": {
    "wishlist": true,
    "reviews": true,
    "coupons": true,
    "beautyAI": false,
    "skinAnalysis": false,
    "hairAnalysis": false
  }
}
```
*(Actual client schema and validated configs will be implemented in Phase 2 and Phase 9.)*
