# Requirements traceability | draft

| Requirements | Candidate source modules (not proven behavior) | Required verification | Status |
|---|---|---|---|
| FR-01, FR-04 | `back_end/src/routes/chat.routes.js`, `back_end/src/db/conversation.model.js` | quota, multi-account persistence E2E | NOT TESTED |
| FR-02, FR-03 | `back_end/src/routes/auth.routes.js`, `back_end/src/middleware/auth.js` | auth/role E2E | NOT TESTED |
| FR-05, FR-06 | `back_end/src/services/llm/llmClient.js`, `back_end/src/services/graphrag/embeddingClient.js` | live Ollama inference | BLOCKED |
| FR-07, FR-08, FR-09 | `back_end/src/services/graphrag/`, document management TBD | ingest/retrieve/citation test | NOT TESTED |
| FR-10 | `src/components/MedicalDisclaimer.jsx`, `src/components/MessageBubble.jsx` | DOM/streaming/history/export test | PARTIAL STATIC ONLY |
| FR-11 | `back_end/src/services/chat/`, policies TBD | medical safety evaluation | NOT TESTED |
| FR-12, FR-13 | `back_end/src/config/plans.js`, `back_end/src/routes/payment.routes.js` | entitlements, Sandbox webhook E2E | CONFIG TEST ONLY |
| FR-14 | `back_end/src/routes/admin.routes.js`, `src/components/DashboardView.jsx` | real DB dashboard validation | NOT TESTED |
| FR-15 | `back_end/src/routes/account.routes.js`, `src/components/LegalPage.jsx` | privacy/deletion E2E | NOT TESTED |
