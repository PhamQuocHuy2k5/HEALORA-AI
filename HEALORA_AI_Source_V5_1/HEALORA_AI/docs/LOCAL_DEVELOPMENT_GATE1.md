# HEALORA AI – Gate 1: Local free-development verification

This is an audit and verification helper, **not** proof the complete product works.

## Run on Windows PowerShell

From the extracted project root:

```powershell
node scripts/create-local-config.mjs
node --test scripts/local-preflight.test.mjs
node scripts/local-preflight.mjs
```

Configuration generation never overwrites `.env`. It creates random development secrets, not production-ready credentials. Keep those files private. If you previously created .env, review it manually.

To install and verify modules, with network access available:

```powershell
npm ci
npm run build
npm test
cd back_end
npm ci
npm test
```

To run an AI model locally (after installing Ollama):

```powershell
ollama pull qwen2.5:3b
ollama pull nomic-embed-text
```

The local preflight writes `docs/audit/LOCAL_PREFLIGHT_RESULT.json`. A BLOCKED result is normal until dependencies and Ollama are installed. `MongoDB` and `Neo4j` readiness are not verified by this offline utility; use the backend readiness endpoint and integration tests when running services.

## Key safety / cost requirements

- `AI_PROVIDER=ollama` and `PAYPAL_MODE=sandbox` with `ALLOW_REAL_PAYMENTS=false`.
- Local AI does not require paid API keys. Actual commercial deployment may require paid infrastructure and payment transaction fees.
- The payment Sandbox cannot be considered verified without credentials and end-to-end tests.
- Avoid using real patient data during academic development.
- If using Docker Compose, the MongoDB settings in generated backend `.env` must be adjusted to match Docker credentials and network names; do not assume the localhost template works inside containers.
- A successful static check or preflight is not Gate 1 acceptance. Human review and verified system-level tests are still needed.

## Additional Gate 1 verification (local service probes)

Run `npm run test:preflight` to execute all offline preflight tests. Once local services are installed and configured, run `node scripts/local-preflight.mjs` again. It now checks MongoDB local TCP reachability and reads `/api/monitoring/ready` from the **local** backend.

**Important distinction:** A successful MongoDB TCP check only proves the port is reachable; it does not establish authentication, ability to query, or data integrity. The backend readiness endpoint checks the app's configured MongoDB and Ollama state but does not establish the full business/RAG/Free-Premium end-to-end workflows. HTTP service checks are restricted to localhost to prevent arbitrary external requests. Neither test substitutes for an integrated end-to-end run.
