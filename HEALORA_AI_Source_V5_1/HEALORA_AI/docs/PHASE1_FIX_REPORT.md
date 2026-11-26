# Gate 1 – Targeted technical fixes

## Applied
- Guest quota: removed client-controlled `x-guest-session-id` from limiter key; keyed by Express `req.ip` instead. Proxy configuration must be audited in deployment; IP limits can affect shared-network users and cannot prevent all evasion.
- Dedicated bilingual `MedicalDisclaimer` below each assistant message, including while streaming. Chat-level warning remains.
- Docker Backend now connects to a host Ollama URL rather than Docker localhost and no longer starts 9Router. Host networking/firewall requirements documented.
- Dev mock message no longer tells users to purchase/configure OpenRouter keys.
- Removed stale production sample domain; normalizing remaining legacy branding is a separate review.

## Not accepted as tested
- End-to-end AI, MongoDB, Neo4j, authentication, RAG citation and sandbox payment flows.
- Docker runtime startup with an actual running Ollama server.
- Clinical content accuracy and emergency triage.

## Gate
**BLOCKED:** Do not advance to Phase 2 until runtime build, security, and integration evidence is available and the user approves.

## Continued gate work (2026-11-08)
- Payment mode now fails closed for live payments unless production mode, valid credentials and `ALLOW_REAL_PAYMENTS=true` are explicitly provided.
- Sandbox payment keys are optional even in `NODE_ENV=production`, so the non-payment application can operate without creating a PayPal account.
- Added dependency-free orchestration test `scripts/security-config-check.mjs` (standalone; no npm dependencies required).
- Development remains strictly sandbox-only by default. Any real payment flow must be separately authorized, configured, and tested.
