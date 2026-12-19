# Security & Privacy Baseline

Foundational controls enforced starting in Phase 2/3 and audited thoroughly in Phase 10:

## Application & API Security
- **Validation:** All inputs (body, params, query, headers, env vars, store configs) validated with Zod schemas at boundaries.
- **Authentication:** Strong password hashing (Argon2 or bcrypt with tuned cost), opaque/rotated sessions stored server-side, secure `HttpOnly`, `SameSite`, `Secure` cookies (never `localStorage` for auth tokens).
- **Authorization & RBAC:** Every protected route verifies authentication, role/permissions, and resource ownership on the backend. Feature availability is also enforced server-side (`requireFeature`).
- **CSRF & CORS:** Strict origin allowlist per client deployment; CSRF protection (origin check + double-submit/synchronizer token) on state-changing cookie-authenticated requests.
- **HTTP Hardening:** Helmet security headers, request body size limits, JSON depth/payload sanity, tiered rate limiting (stricter on auth, OTP, coupon, webhook, AI endpoints).
- **Payments & Webhooks:** Cryptographic HMAC signature verification over raw request body, idempotency keys on order/payment mutations, server-derived totals only (never trust frontend amounts or redirect flags).
- **Uploads:** Allowlisted MIME types, magic-byte validation, file size caps, sanitized filenames, private/signed delivery for sensitive customer media (e.g., skin/hair photos). Malware-scanning adapter hook documented for production deployment.
- **Audit Logging:** Record admin CRUD changes, role/permission updates, payment/refund state transitions, and consent/deletion events with redacted sensitive fields.

## Secret Management
- Zero secrets in frontend bundles (`VITE_*` variables are strictly public).
- Independent secrets per client; `.env` files excluded via `.gitignore`.
- No hardcoded API keys or fallback production secrets in source code.

## Privacy & Cosmetic AI Safety
- Explicit, timestamped user consent before collecting or analyzing personal images (skin/hair analysis, virtual try-on).
- Controlled access (owner + explicitly authorized admins only) and hard-delete workflow for user photos and derived analysis data.
- AI outputs carry non-medical cosmetic guidance disclaimers and never diagnose diseases.
- AI-generated product copy/marketing claims require admin approval before publishing.
