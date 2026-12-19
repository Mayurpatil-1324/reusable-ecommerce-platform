# `@platform/backend`

Node.js + Express modular monolith backend serving a dedicated MongoDB database per client.

- **Status:** Phase 1 scaffold only (no server, routes, or models implemented yet).
- **Planned Phases:** Phase 3 (foundation/auth/DB), Phase 4 (product engine/inventory), Phase 5 (cart/orders/payments/shipping), Phase 8 (optional cosmetics extension & AI gateway).
- **Rules:** Core modules must never depend on vertical-specific extensions. External providers sit behind adapter interfaces.
