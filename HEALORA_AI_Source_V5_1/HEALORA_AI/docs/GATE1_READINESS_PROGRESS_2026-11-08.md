# HEALORA AI – Gate 1: Core readiness checks (2026-11-08)

## Scope
This is a continued *Gate 1* improvement, not a passed release acceptance. No paid APIs or services introduced.

## Changes
- Added `back_end/src/utils/readiness.js`: dependency-free, bounded Ollama model availability check and combined core readiness evaluation.
- Added `GET /api/monitoring/ready`: HTTP 200 only when MongoDB is connected and Ollama responds with both configured chat and embedding models; otherwise 503. No URLs, secrets, or chat content exposed.
- Existing `GET /api/monitoring/health` continues to act as a lightweight liveness check; it does not establish AI readiness.
- Added six tests in `back_end/src/utils/readiness.test.mjs`, runnable using built-in Node test runner without npm packages.

## Actual verification on this machine
- `node --test back_end/src/utils/readiness.test.mjs`: **6/6 PASS**.
- `node --check back_end/src/routes/monitoring.routes.js`: **PASS** (syntax only).
- `node scripts/gate1-verification.mjs`: **9/9 PASS** (static assertions).
- `node scripts/security-config-check.mjs`: **6/6 PASS** (config tests).

## Not verified / Gate 1 remains BLOCKED
- Frontend build and full Vitest suite (node_modules unavailable in this workspace).
- Live request to `/api/monitoring/ready` (MongoDB, Ollama, Docker not running here).
- Neo4j connectivity, quality and provenance of medical knowledge, and end-to-end medical safety.
- Payments, login, admin, rate limits and data handling under production conditions.
- License audit of all inherited dependencies and source files.

**Note:** Core readiness does not check Neo4j, Redis, RAG content, or payment dependencies. A `ready` result means only MongoDB and the two Ollama models can be reached; it does not imply the entire app or medical AI is safe for use.

## Verification on Windows (from project root)
```powershell
node --test back_end/src/utils/readiness.test.mjs
node scripts/gate1-verification.mjs
node scripts/security-config-check.mjs
# After starting backend, MongoDB and Ollama and downloading both configured models:
Invoke-WebRequest http://localhost:4000/api/monitoring/ready | Select-Object -ExpandProperty Content
```

## Cost policy
All added code uses built-in Node.js APIs and existing dependencies. No new software purchase, credit, external AI API, hosting or payment required. Network downloads for local dependencies/models may be needed.
