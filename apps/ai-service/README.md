# AI Service (Python + FastAPI)

Isolated Python + FastAPI microservice for AI-powered features (beauty assistant, skin/hair analysis, semantic/image search, review summarization, recommendations, content/SEO drafts, analytics insights).

- **Status:** Phase 1 documentation placeholder only (intentionally excluded from `npm` workspaces).
- **Planned Phase:** Phase 8.
- **Prerequisite:** Install Python 3.12+ (or use Docker) before Phase 8 begins; only the Windows Store stub is currently present on this workstation.
- **Security Rules:**
  - Never connects directly to MongoDB.
  - Accepts only authenticated requests from `@platform/backend` with minimal required payloads.
  - Cosmetic guidance only (no medical diagnosis).
  - Requires explicit user consent before processing personal images.
